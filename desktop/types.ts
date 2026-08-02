/** An unguessable token shared only between the Electron host and local PDF bridge. */
export type PdfBridgeToken = string;

/** Generates one bridge token for each desktop application launch. */
export type PdfBridgeTokenGenerator = () => PdfBridgeToken;

/** Values required to start the local SvelteKit server from Electron. */
export interface DesktopServerInput {
	dataDir: string;
	host: string;
	port: number;
	pdfToken: PdfBridgeToken;
}

/** Injectable dependencies and bounds for a local-server readiness check. */
export interface WaitForServerOptions {
	timeoutMs?: number;
	intervalMs?: number;
	fetch?: (url: string) => Promise<{ ok: boolean }>;
	sleep?: (milliseconds: number) => Promise<void>;
	now?: () => number;
}
