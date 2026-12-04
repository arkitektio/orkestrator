import { IpcTransport } from './IpcTransport';
import { AppModule } from './AppModule';
import { ipcMain } from 'electron';
import fs from 'fs';
import https from 'https';
import type { ClientRequestArgs } from 'http';
import type { Duplex } from 'stream';
import { TLSSocket } from 'tls';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { NO_TRUST, pinnedTls, type NodeTrust } from '../trust/nodeFetch';
import { BigFileUploadGrant } from '../schemas/mikro'; // or whatever the type is, I can use any here
import { digestFile, partSizeFor, sampleFile } from './fileIdentity';
import { scanDropped } from './folderTree';

// The AWS SDK talks over Node's TLS stack, which the session's certificate
// verify proc (src/main/trust) does not cover — that only applies to
// Chromium's net stack. Datalayer deployments routinely use self-signed or
// expired certs, so a datalayer the user's fakts name is let through here too
// (`trust.allows`); a strict hub's datalayer is verified against its pinned
// certificate alone (`trust.pinsFor`); any other host is verified as usual. keepAlive
// mirrors the SDK's default agent; dropping it would force a fresh TLS
// handshake per multipart part.
//
// Lenient still refuses a chain Electron's Node reports as revoked: that is
// how its compiled-in SPKI blocklist (the compromised eMudhra intermediates)
// fails, and `rejectUnauthorized: false` would otherwise swallow it.
const refuseRevoked = <T extends Duplex | null | undefined>(socket: T): T => {
    if (!(socket instanceof TLSSocket)) return socket;
    const check = () => {
        const reason = socket.authorizationError as unknown;
        const code = typeof reason === 'string' ? reason : (reason as { code?: string } | undefined)?.code;
        if (code === 'CERT_REVOKED') socket.destroy(new Error('The server presented a revoked or blocked certificate'));
    };
    if (socket.authorizationError) check();
    else socket.once('secureConnect', check);
    return socket;
};

class LenientHttpsAgent extends https.Agent {
    createConnection(options: ClientRequestArgs, callback?: (err: Error | null, stream: Duplex) => void) {
        return refuseRevoked(super.createConnection(options, callback));
    }
}

const httpsAgents = {
    strict: new https.Agent({ keepAlive: true, maxSockets: 50 }),
    lenient: new LenientHttpsAgent({ keepAlive: true, maxSockets: 50, rejectUnauthorized: false }),
};

/** What the datalayer agents ask of `src/main/trust` (shared with main's other Node requests). */
export type DatalayerTrust = NodeTrust;

/** One pinned agent per set of certificates: keepAlive is only worth anything if it is reused. */
const pinnedAgents = new Map<string, https.Agent>();
const pinnedAgent = (pems: readonly string[]): https.Agent => {
    const key = pems.join("\n");
    let agent = pinnedAgents.get(key);
    if (!agent) {
        // Node verifies the chain and the name against these alone; no public roots.
        agent = new https.Agent({ keepAlive: true, maxSockets: 50, ...pinnedTls(pems) });
        pinnedAgents.set(key, agent);
    }
    return agent;
};

/**
 * A datalayer behind an organisation mesh is only reachable from main through
 * the mesh sidecar's SOCKS5 port (the renderer gets there via the session's
 * PAC script; Node does not). `socks5h` = the sidecar resolves the name, so
 * MagicDNS works without touching the OS resolver. Same TLS policy as above.
 */
export const datalayerAgentFor = (
    endpointUrl: string | undefined,
    proxyPortForHost?: (host: string) => number | undefined,
    trust: DatalayerTrust = NO_TRUST,
): { httpAgent: SocksProxyAgent | undefined; httpsAgent: SocksProxyAgent | https.Agent } => {
    let host: string | undefined;
    try {
        host = endpointUrl ? new URL(endpointUrl).hostname : undefined;
    } catch {
        host = undefined;
    }
    const pins = host != null ? trust.pinsFor(host) : undefined;
    const lenient = !pins && host != null && trust.allows(host);
    const port = host ? proxyPortForHost?.(host) : undefined;
    if (!port) {
        return {
            httpAgent: undefined,
            httpsAgent: pins ? pinnedAgent(pins) : lenient ? httpsAgents.lenient : httpsAgents.strict,
        };
    }
    const options = { keepAlive: true, maxSockets: 50 };
    const agent = pins
        ? new PinnedSocksProxyAgent(`socks5h://127.0.0.1:${port}`, options, pins)
        : lenient
          ? new LenientSocksProxyAgent(`socks5h://127.0.0.1:${port}`, options)
          : new SocksProxyAgent(`socks5h://127.0.0.1:${port}`, options);
    return { httpAgent: agent, httpsAgent: agent };
};

/** The SOCKS agent for a strict host: its pinned certificates are the only trust roots. */
class PinnedSocksProxyAgent extends SocksProxyAgent {
    constructor(
        uri: string,
        options: ConstructorParameters<typeof SocksProxyAgent>[1],
        private readonly pins: readonly string[],
    ) {
        super(uri, options);
    }

    connect(req: Parameters<SocksProxyAgent["connect"]>[0], opts: Parameters<SocksProxyAgent["connect"]>[1]) {
        return super.connect(req, { ...opts, ...pinnedTls(this.pins) } as typeof opts);
    }
}

/** The SOCKS agent for a host whose bad certificate is allowed (revoked still refused). */
class LenientSocksProxyAgent extends SocksProxyAgent {
    async connect(req: Parameters<SocksProxyAgent["connect"]>[0], opts: Parameters<SocksProxyAgent["connect"]>[1]) {
        return refuseRevoked(await super.connect(req, { ...opts, rejectUnauthorized: false } as typeof opts));
    }
}

export class BigFileUploadService implements AppModule {
    private ipcTransport: IpcTransport;
    private activeUploads: Map<string, Upload> = new Map();

    setup() {
        // Required for implementing AppModule
    }

    private readonly proxyPortForHost?: (host: string) => number | undefined;
    private readonly trust?: DatalayerTrust;

    constructor(
        ipcTransport: IpcTransport,
        proxyPortForHost?: (host: string) => number | undefined,
        trust?: DatalayerTrust,
    ) {
        this.ipcTransport = ipcTransport;
        this.proxyPortForHost = proxyPortForHost;
        this.trust = trust;

        ipcMain.handle("upload:bigFile", async (event, args: { uploadId: string, path: string, grant: BigFileUploadGrant, endpointUrl: string }) => {
            return this.handleUpload(event, args);
        });

        // What mikro compares before an upload (`fileCandidates`): 12 MiB read, whatever the size.
        ipcMain.handle("upload:sample", async (_event, args: { path: string }) => sampleFile(args.path));
        // The whole file's digest, read once: asked only when a sample matched, to tell a
        // copy from a file that only shares its size and those windows.
        ipcMain.handle("upload:digest", async (_event, args: { path: string }) => digestFile(args.path));
        // What a drop from the OS holds: a dropped folder reaches the renderer as an
        // empty File, so its tree is read here, from the paths the drop gave.
        ipcMain.handle("upload:scanDropped", async (_event, args: { paths: string[] }) => scanDropped(args.paths));

        ipcMain.handle("upload:cancel", async (_event, args: { uploadId: string }) => {
            const upload = this.activeUploads.get(args.uploadId);
            if (upload) {
                await upload.abort();
                this.activeUploads.delete(args.uploadId);
            }
        });
    }

    async handleUpload(event: Electron.IpcMainInvokeEvent, args: { uploadId: string, path: string, grant: BigFileUploadGrant, endpointUrl: string }) {
        const { uploadId, path, grant } = args;

        const s3Client = new S3Client({
            region: "us-east-1", // MinIO doesn't care but needs an AWS region
            endpoint: args.endpointUrl || undefined, // Endpoint isn't in grant usually, wait it's passed or defined otherwise
            credentials: {
                accessKeyId: grant.accessKey,
                secretAccessKey: grant.secretKey,
                sessionToken: grant.sessionToken,
            },
            forcePathStyle: true,
            requestHandler: datalayerAgentFor(args.endpointUrl, this.proxyPortForHost, this.trust),
        });

        const fileStream = fs.createReadStream(path);
        fileStream.on('error', (err) => {
            console.error("File stream error:", err);
            this.ipcTransport.sendTo(event.sender, `upload-error-${uploadId}`, { error: err.message });
        });

        const upload = new Upload({
            client: s3Client,
            params: {
                Bucket: grant.bucket,
                Key: grant.key,
                Body: fileStream,
                // A SHA-256 on every part, in the digest's parts: the object store
                // verifies each part as it arrives and reports the composite, which
                // is the file's digest, so the server never reads it again. Not read
                // off the grant: an older hub that names neither still takes them.
                ChecksumAlgorithm: "SHA256",
            },
            partSize: partSizeFor(fs.statSync(path).size),
            leavePartsOnError: false, // delete parts on error
        });

        this.activeUploads.set(uploadId, upload);

        upload.on("httpUploadProgress", (progress) => {
            this.ipcTransport.sendTo(event.sender, `upload-progress-${uploadId}`, {
                loaded: progress.loaded,
                total: progress.total,
            });
        });

        try {
            await upload.done();
            this.activeUploads.delete(uploadId);
            return grant.store;
        } catch (e: any) {
            this.activeUploads.delete(uploadId);
            throw e;
        }
    }
}
