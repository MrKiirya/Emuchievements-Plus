import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const HOST = "https://client-update.steamstatic.com";

/** Manifests of the client on Steam Deck. The ones ending in `ubuntu12` are no longer updated. */
export const CHANNELS = {
	stable: "steam_client_steamdeck_stable_steamrt64",
	beta: "steam_client_steamdeck_publicbeta_steamrt64",
};

const PACKAGE = "steamui_websrc_all";
const MAX_SIZE = 200 * 1024 * 1024;
const TIMEOUT_MS = 2 * 60 * 1000;
const ATTEMPTS = 3;

/** Returns the client version and the archive with the interface. */
export function parseManifest(manifest)
{
	const version = /"version"\s+"(\d+)"/.exec(manifest)?.[1];
	const entry = new RegExp(`"${PACKAGE}"\\s*\\{([^{}]*)\\}`).exec(manifest)?.[1] ?? "";
	const value = (key) => new RegExp(`"${key}"\\s+"([^"]*)"`).exec(entry)?.[1];
	const file = value("file");
	const size = Number(value("size"));
	const sha256 = value("sha2");
	if (
		!version ||
		!new RegExp(`^${PACKAGE}\\.zip\\.[0-9a-f]{40}$`).test(file ?? "") ||
		!(size > 0 && size <= MAX_SIZE) ||
		!/^[0-9a-f]{64}$/.test(sha256 ?? "")
	)
	{
		throw new Error("The client manifest has an unexpected format");
	}
	return { version, file, size, sha256 };
}

export function verifyArchive(data, { size, sha256 })
{
	if (data.length !== size || createHash("sha256").update(data).digest("hex") !== sha256)
	{
		throw new Error("The archive does not match the size or checksum in the manifest");
	}
}

async function download(name)
{
	for (let attempt = 1; ; attempt++)
	{
		try
		{
			const response = await fetch(`${HOST}/${name}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
			if (!response.ok)
			{
				throw new Error(`HTTP ${response.status}`);
			}
			return Buffer.from(await response.arrayBuffer());
		} catch (error)
		{
			if (attempt === ATTEMPTS)
			{
				throw new Error(`Could not download ${name}: ${error.message}`);
			}
			await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
		}
	}
}

export async function readManifest(channel)
{
	return parseManifest((await download(CHANNELS[channel])).toString("utf8"));
}

/** Unpacks the scripts of the interface into `folder` and returns the path of its `steamui` folder. */
export async function unpackInterface(manifest, folder)
{
	const data = await download(manifest.file);
	verifyArchive(data, manifest);
	const archive = join(folder, "steamui.zip");
	await writeFile(archive, data);
	await promisify(execFile)("unzip", ["-q", archive, "steamui/*.js", "-d", folder]);
	return join(folder, "steamui");
}
