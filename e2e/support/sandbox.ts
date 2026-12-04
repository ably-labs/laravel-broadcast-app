// Ported from ably-forks/laravel-echo packages/laravel-echo/tests/ably/setup/sandbox.ts.
// The app is created MAU-enforced, so only identified clients can connect, which is what the v2
// libraries are built for. Creation is retried on 50000, 50003, 5xx errors, timeouts and network errors
// (fetch rejects with "fetch failed" when there is no HTTP response; Echo reports those as 50000).
const url = 'https://sandbox-rest.ably.io/apps';

export interface SandboxApp {
    appId: string;
    keys: { keyStr: string }[];
}

async function request(method: string, target: string, body?: object, headers: Record<string, string> = {}, timeoutMs = 5000) {
    const response = await fetch(target, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
        let code: number | undefined;
        try {
            code = JSON.parse(text)?.error?.code;
        } catch {
            // not JSON
        }
        throw Object.assign(new Error(`HTTP ${response.status} ${method} ${target}`), { statusCode: response.status, code });
    }
    return { status: response.status, json: text ? JSON.parse(text) : undefined };
}

/** Errors that are worth another attempt: no response at all, a timeout, or a server-side failure. */
export function isTransient(error: any): boolean {
    const noResponse = error?.name === 'TypeError' && error?.message === 'fetch failed';
    return noResponse || error?.name === 'TimeoutError' || error?.code === 50000 || error?.code === 50003 || (error?.statusCode ?? 0) >= 500;
}

export async function createSandboxApp(): Promise<SandboxApp> {
    for (let attempt = 1; ; attempt++) {
        try {
            return (await request('POST', url, { keys: [{}], namespaces: [], mauEnforced: true })).json;
        } catch (error: any) {
            if (!isTransient(error) || attempt >= 3) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
    }
}

/** Returns the HTTP status of the deletion. */
export async function deleteSandboxApp(app: SandboxApp): Promise<number> {
    const authorization = 'Basic ' + Buffer.from(app.keys[0].keyStr).toString('base64');
    return (await request('DELETE', `${url}/${app.appId}`, undefined, { Authorization: authorization }, 10_000)).status;
}
