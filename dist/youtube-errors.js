export function classifyYouTubeResponse(data, status, endpoint) {
  if (status >= 200 && status < 300 && Array.isArray(data?.items)) return "ok";
  const error = data?.error;
  const details = [
    ...(Array.isArray(error?.errors) ? error.errors : []),
    ...(Array.isArray(error?.details) ? error.details : [])
  ];
  const reasons = details.map(detail => String(detail?.reason || "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  const evidence = `${reasons.join(" ")} ${error?.message || ""}`;

  if (/commentsdisabled/i.test(evidence)) return "comments-disabled";
  if (/live.?chat.?ended/i.test(evidence)) return "chat-ended";
  if (/live.?chat.?(disabled|not.?found)/i.test(evidence)) return "chat-unavailable";
  if (/videochartnotfound/i.test(evidence)) return "unavailable";
  if (reasons.some(reason => /^(?:api)?key(?:quota|rate)(?:limit)?(?:exceeded|limit)$/.test(reason))) return "key-rate";
  if (/quota.?exceeded|daily.?limit|exceeded.*quota|quota.*exceeded/i.test(evidence)) return "quota";
  if (status === 429 || /rate.?limit|resource_exhausted/i.test(evidence)) return "rate";
  if (status === 401 || /key.?invalid|invalid api key|key (?:is )?(?:invalid|expired|revoked|not valid)|apikey(?:expired|revoked|notfound|missing)/i.test(evidence)) {
    return "invalid";
  }
  if (/access.?not.?configured|servicedisabled|api has not been used|api.*disabled/i.test(evidence)) return "disabled";
  if (/apikey\w*(?:blocked|restricted|notallowed)|iprefererblocked|refer+er.*blocked|api key.*(?:restrict|not allowed|not authorized)/i.test(evidence)) {
    return "restricted";
  }
  if (endpoint === "liveChat/messages" && reasons.includes("forbidden")) return "chat-unavailable";
  if (status === 404) return "unavailable";
  if (status >= 500) return "network";
  return "unknown";
}

export function keyCooldown(code) {
  if (code === "key-rate") return 30000;
  return ["invalid", "disabled", "restricted"].includes(code) ? 300000 : 0;
}
