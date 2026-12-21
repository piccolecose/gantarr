import { describe, expect, it, vi } from "vitest";
import { buildMcpServer } from "#/lib/mcp-server";
import { handleMcpRequest } from "./mcp-handler";

function post(body: string): Request {
	return new Request("https://gantarr.app/mcp", { method: "POST", body });
}

describe("handleMcpRequest", () => {
	it("answers an initialize request with the JSON-RPC result", async () => {
		const server = buildMcpServer("https://gantarr.app");
		const initialize = {
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-03-26",
				capabilities: {},
				clientInfo: { name: "test", version: "1.0.0" },
			},
		};
		const response = await handleMcpRequest(
			post(JSON.stringify(initialize)),
			server,
		);
		expect(response.status).toBe(200);
		const body = await response.json();
		expect(body.jsonrpc).toBe("2.0");
		expect(body.id).toBe(1);
		expect(body.result.serverInfo.name).toBe("gantarr");
	});

	it("returns a 500 JSON-RPC internal error for a malformed body", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		const server = buildMcpServer("https://gantarr.app");
		const response = await handleMcpRequest(post("{not json"), server);
		expect(response.status).toBe(500);
		const body = await response.json();
		expect(body.jsonrpc).toBe("2.0");
		expect(body.id).toBeNull();
		expect(body.error.code).toBe(-32603);
		expect(typeof body.error.data).toBe("string");
		spy.mockRestore();
	});
});
