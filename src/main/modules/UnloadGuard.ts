import { app, BrowserWindow, dialog, type MessageBoxSyncOptions } from 'electron';
import { AppModule } from './AppModule';

/** What the native prompt says when a window with unsaved changes is about to close or reload. */
export const UNLOAD_PROMPT: MessageBoxSyncOptions = {
    type: 'warning',
    buttons: ['Leave', 'Stay'],
    defaultId: 1,
    cancelId: 1,
    title: 'Unsaved changes',
    message: 'Leave without saving?',
    detail: 'Some changes in this window are not saved yet. Leaving throws them away.',
};

/**
 * A page with unsaved changes (the renderer's tab close guards) cancels `beforeunload`.
 * Electron then closes nothing and says nothing, so the window would just refuse to close:
 * here every window asks instead, and leaving goes on with the close (or the quit, or the
 * update's restart) when the user says so.
 */
export class UnloadGuard implements AppModule {
    setup() {
        app.on('web-contents-created', (_event, contents) => {
            contents.on('will-prevent-unload', (event) => {
                const window = BrowserWindow.fromWebContents(contents);
                const choice = window ? dialog.showMessageBoxSync(window, UNLOAD_PROMPT) : dialog.showMessageBoxSync(UNLOAD_PROMPT);
                // Default prevented: the page's `beforeunload` is ignored, and it unloads.
                if (choice === 0) event.preventDefault();
            });
        });
    }
}
