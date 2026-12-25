import { execFile } from "child_process";

/**
 * The only place in the extension that starts a process.
 * Arguments are passed as an array and no shell is used.
 */
export function runCommand(
    file: string,
    args: string[],
    timeoutMs = 30_000,
): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(
            file,
            args,
            {
                timeout: timeoutMs,
                maxBuffer: 16 * 1024 * 1024,
                windowsHide: true,
            },
            (error, stdout, stderr) => {
                if (error) {
                    const detail = (stderr || error.message).trim();
                    reject(new Error(detail));
                    return;
                }
                resolve(stdout);
            },
        );
    });
}
