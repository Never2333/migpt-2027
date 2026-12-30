import { uuid } from '../utils/hash.js';
import { readJSON, writeJSON } from '../utils/io.js';
import { getAccount } from './account.js';
import { MiNA } from './mina.js';
import { MIoT } from './miot.js';
import type { MiAccount } from './typing.js';

interface Store {
  miot?: MiAccount;
  mina?: MiAccount;
}
const kConfigFile = process.env.MIGPT_STATE_FILE ?? '.mi.json';
type ServiceName = 'miot' | 'mina';
const credentialCache: Partial<
  Record<ServiceName, { userId?: string; password?: string; passToken?: string }>
> = {};

function persistableAccount(account: MiAccount): MiAccount {
  const device: any = account.device ?? {};
  const safeDevice =
    account.sid === 'micoapi'
      ? {
          deviceId: device.deviceId ?? device.deviceID,
          deviceID: device.deviceID,
          serialNumber: device.serialNumber,
          hardware: device.hardware,
          deviceSNProfile: device.deviceSNProfile,
          name: device.name,
          alias: device.alias,
          miotDID: device.miotDID,
          mac: device.mac,
        }
      : {
          did: device.did,
          name: device.name,
          mac: device.mac,
          model: device.model,
          desc: device.desc,
        };

  return {
    sid: account.sid,
    deviceId: account.deviceId,
    userId: account.userId,
    did: account.did,
    device: safeDevice as any,
  };
}

export async function getMiService(config: {
  service: ServiceName;
  userId?: string;
  password?: string;
  passToken?: string;
  did?: string;
  relogin?: boolean;
}) {
  const { service, relogin, userId, password, passToken, did } = config;
  const requestedCredentials = { userId, password, passToken };
  if (!relogin) credentialCache[service] = requestedCredentials;
  const overrides: any = relogin
    ? credentialCache[service] ?? {}
    : { ...requestedCredentials, did };
  if (overrides.passToken) {
    overrides.pass = {
      ...overrides.pass,
      passToken: overrides.passToken,
    };
  }
  const randomDeviceId = `android_${uuid()}`;
  const loadedStore: Store = (await readJSON(kConfigFile)) ?? {};
  const store: Store = {};
  let storeChanged = false;
  for (const name of ['miot', 'mina'] as const) {
    const saved = loadedStore[name];
    if (!saved) continue;
    const sanitized = persistableAccount(saved);
    store[name] = sanitized;
    if (JSON.stringify(saved) !== JSON.stringify(sanitized)) {
      storeChanged = true;
    }
  }
  if (storeChanged) {
    await writeJSON(kConfigFile, store);
  }
  let account = {
    deviceId: randomDeviceId,
    ...store[service],
    ...overrides,
    sid: service === 'miot' ? 'xiaomiio' : 'micoapi',
  };
  if (!account.passToken && (!account.userId || !account.password)) {
    console.error('❌ 未配置小米凭据，请设置 XIAOMI_PASS_TOKEN，或同时设置 XIAOMI_USER_ID 和 XIAOMI_PASSWORD');
    return;
  }
  account = await getAccount(account);
  if (!account?.serviceToken || !account.pass?.ssecurity) {
    return undefined;
  }
  store[service] = persistableAccount(account);
  await writeJSON(kConfigFile, store);
  return service === 'miot' ? new MIoT(account as any) : new MiNA(account as any);
}
