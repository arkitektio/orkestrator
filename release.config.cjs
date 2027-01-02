/**
 * Both channels are released from main (release.yaml sets RELEASE_CHANNEL):
 * "stable" cuts v8.90.0 from everything since the last stable release, anything
 * else a beta, v8.90.0-beta.1, which the app offers on its Next channel.
 *
 * semantic-release wants one plain release branch beside a prerelease one: the
 * `stable` branch is only there for that, nothing is ever pushed to it.
 */
const stable = process.env.RELEASE_CHANNEL === "stable";

module.exports = {
  branches: stable ? ["main"] : ["stable", { name: "main", prerelease: "beta", channel: "next" }],
  plugins: [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    [
      "@semantic-release/changelog",
      {
        "changelogFile": "CHANGELOG.md"
      }
    ],
    [
      "@semantic-release/npm",
      {
        "npmPublish": false
      }
    ],
    [
      "@semantic-release/git",
      {
        "assets": [
          "package.json",
          "CHANGELOG.md",
          "src/renderer/src/tested.json"
        ]
      }
    ],
    [
      "@semantic-release/github",
      {
        "assets": [
          {
            "path": "dist/catalog/blok-catalog.json",
            "label": "Blok catalog (registerUiCatalog payload)"
          },
          {
            "path": "dist/catalog/orkestrator@1.json",
            "label": "Blok catalog (the published catalog, spec format)"
          }
        ]
      }
    ]
  ],
};
