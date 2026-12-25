import type { AsyncMountable, Mountable } from "./System";

/**
 * Removes the hooks, last one first, without waiting between them. When the plugin is updated,
 * Decky loads the new version right away, and a later removal would affect its hooks.
 */
export async function unmountAll(mounts: readonly (Mountable | AsyncMountable)[], onError: (error: any) => void): Promise<void>
{
	await Promise.all([...mounts].reverse().map(async (mount) =>
	{
		try
		{
			await mount.unMount();
		} catch (error)
		{
			onError(error);
		}
	}));
}
