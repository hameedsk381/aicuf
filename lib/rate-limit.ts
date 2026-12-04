import { RATE_LIMIT } from "./constants"
import { getRedisClient } from "./redis"

const incrementWindow = `
  local count = redis.call("INCR", KEYS[1])
  if count == 1 then redis.call("PEXPIRE", KEYS[1], ARGV[1]) end
  return {count, redis.call("PTTL", KEYS[1])}
`

export async function checkRateLimit(identifier: string, config = RATE_LIMIT.REGISTRATION) {
  const [count, ttl] = await getRedisClient().eval(
    incrementWindow, 1, "limit:" + identifier, config.interval,
  ) as [number, number]
  return {
    success: count <= config.maxRequests,
    remaining: Math.max(0, config.maxRequests - count),
    resetTime: Date.now() + Math.max(0, ttl),
  }
}
