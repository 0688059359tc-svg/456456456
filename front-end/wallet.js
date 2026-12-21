const params = new URLSearchParams(location.search);
const host = params.get('rgs_url');
const sessionID = params.get('sessionID');
export const hosted = Boolean(host || sessionID);
const scale = 1_000_000;
let remoteModes;
export let activeRound;

async function request(path, body, origin = '') {
  const response = await fetch(origin + path, {
    ...body && {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)},
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const error = Error(response.status === 409 ? 'Insufficient balance' : 'Game server error (' + response.status + ')');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function wallet(action, fields = {}) {
  if (!sessionID || !host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) throw Error('Missing or invalid Engine launch parameters');
  return request('/wallet/' + action, {sessionID,...fields}, 'https://' + host);
}

function adapt(data) {
  const {round,balance} = data;
  if (!Array.isArray(round.state)) throw Error('Engine returned no game events for this round');
  const total = round.state.findLast(event=>event.type === 'ROUND_END')?.total;
  if (!Number.isSafeInteger(total)) throw Error('Engine returned an incomplete round');
  const payout = round.payout / (scale / 100);
  return {
    bet:round.amount / scale,
    balance:balance.amount / (scale / 100) + (round.active ? payout : 0),
    round:{events:round.state,payoutMultiplier:total}
  };
}

export async function session() {
  if (!hosted) return request('/api/session');
  const [data, config] = await Promise.all([wallet('authenticate'),request('./game-config.json')]);
  remoteModes = new Map(data.config.gameModes.map(mode=>[mode.mode.toLowerCase(),mode]));
  for (const [id,mode] of remoteModes) config.cost[id] = mode.costMultiplier;
  const bets = data.config.betLevels.map(amount=>amount / scale);
  if (!bets.length || !remoteModes.has('base')) throw Error('Engine returned no base game or bet levels');
  if (data.round?.active) activeRound = adapt(data);
  return {config,bets,balance:data.balance.amount / (scale / 100),bet:data.config.defaultBetLevel / scale,
    currency:data.balance.currency,jurisdiction:data.config.jurisdiction};
}

export function available(mode,bet) {
  if (!hosted) return true;
  const remote = remoteModes.get(mode);
  return Boolean(remote && Math.round(bet * scale) <= remote.maxBet);
}

export async function placeBet(bet) {
  if (!hosted) return request('/api/spin',bet);
  if (activeRound) return activeRound;
  if (!available(bet.mode,bet.bet)) throw Error('This bet is unavailable in the selected mode');
  const data = await wallet('play',{mode:remoteModes.get(bet.mode).mode,amount:Math.round(bet.bet * scale)});
  const result = adapt(data);
  if (data.round.active) activeRound = result;
  return result;
}

export async function settle(balance) {
  if (!activeRound) return balance;
  const result = await wallet('end-round');
  activeRound = undefined;
  return result.balance.amount / (scale / 100);
}
