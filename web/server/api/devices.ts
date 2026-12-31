import prisma from "../utils/prisma";
import type { Device } from "@prisma/client";
import { computeDeviceState } from "../utils/deviceState";

/** Only admins get the keys of the litter box, and nobody gets the Tuya secret back. */
function hideSecrets({ localKey, tuyaClientId, tuyaClientSecret, ...device }: Device, isAdmin: boolean) {
  if (!isAdmin) return device;
  return { ...device, localKey, tuyaClientId, tuyaClientSecret: tuyaClientSecret ? "********" : null };
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  const isAdmin = event.context.userRole === "ADMIN";

  if (method === "GET") {
    const devices = await prisma.device.findMany();
    const devicesWithHeartbeat = await Promise.all(
      devices.map(async (d) => {
        const state = await computeDeviceState(d);
        return {
          ...hideSecrets(d, isAdmin),
          ...state,
        };
      }),
    );
    return { devices: devicesWithHeartbeat };
  }

  if (method === "POST") {
    if (event.context.userRole !== "ADMIN") {
      throw createError({ statusCode: 403, statusMessage: "Only administrators can modify devices." });
    }

    const body = await readBody(event);

    // Create new device
    const device = await prisma.device.create({
      data: {
        name: body.name || "Smart Litter Box",
        mode: body.mode || "local",
        deviceId: body.deviceId,
        ipAddress: body.ipAddress,
        localKey: body.localKey,
        tuyaClientId: body.tuyaClientId,
        tuyaClientSecret: body.tuyaClientSecret,
        tuyaRegion: body.tuyaRegion,
      },
    });

    // Restart daemon
    const nitro = useNitroApp();
    await nitro.hooks.callHook("tuya:restart" as any);
    await nitro.hooks.callHook("mqtt:refresh" as any);

    return { device: hideSecrets(device, isAdmin) };
  }

  if (method === "PUT") {
    const body = await readBody(event);
    const { id, name, mode, deviceId, ipAddress, localKey, tuyaClientId, tuyaClientSecret, tuyaRegion, deodorizerDuration, deodorizerLastReset } = body;
    if (!id) throw new Error("Device ID required for update");

    const safeData: any = {};
    
    // Only admins can modify core device connectivity/identity settings
    if (name !== undefined || mode !== undefined || deviceId !== undefined || ipAddress !== undefined || localKey !== undefined || tuyaClientId !== undefined || tuyaClientSecret !== undefined || tuyaRegion !== undefined) {
      if (event.context.userRole !== "ADMIN") {
        throw createError({ statusCode: 403, statusMessage: "Only administrators can modify core device settings." });
      }
      
      safeData.name = name;
      safeData.mode = mode;
      safeData.deviceId = deviceId;
      safeData.ipAddress = ipAddress;
      safeData.localKey = localKey;
      safeData.tuyaClientId = tuyaClientId;
      safeData.tuyaRegion = tuyaRegion;
      
      if (tuyaClientSecret && tuyaClientSecret !== '********') {
        safeData.tuyaClientSecret = tuyaClientSecret;
      }
    }

    // Both admins and standard users can reset the deodorizer pod
    if (deodorizerDuration !== undefined && ![30, 60].includes(deodorizerDuration)) {
      throw createError({ statusCode: 400, statusMessage: "Invalid deodorizer duration" });
    }
    if (deodorizerDuration !== undefined) safeData.deodorizerDuration = deodorizerDuration;
    if (deodorizerLastReset !== undefined) safeData.deodorizerLastReset = deodorizerLastReset;

    const device = await prisma.device.update({
      where: { id: String(id) },
      data: safeData,
    });

    const nitro = useNitroApp();
    // This disconnects every box for a moment, so not for the deodorizer
    if ("name" in safeData) await nitro.hooks.callHook("tuya:restart" as any);
    await nitro.hooks.callHook("mqtt:refresh" as any);
    await nitro.hooks.callHook("deodorizer:check" as any);

    return { device: hideSecrets(device, isAdmin) };
  }

  if (method === "DELETE") {
    if (event.context.userRole !== "ADMIN") {
      throw createError({ statusCode: 403, statusMessage: "Only administrators can delete devices." });
    }

    const query = getQuery(event);
    if (query.id) {
      await prisma.device.delete({ where: { id: String(query.id) } });
      // Restart daemon
      const nitro = useNitroApp();
      await nitro.hooks.callHook("tuya:restart" as any);
      await nitro.hooks.callHook("mqtt:refresh" as any);
      return { success: true };
    }
  }
});
