-- Usage of the MCP server over the last 30 days: tool calls per visitor.
-- Run with: npm run stats
-- Columns: index1 = monthly visitor ID, blob1 = JSON-RPC method, blob2 = tool, blob3 = API key used, blob4 = country
SELECT
  index1 AS visitor,
  blob4 AS country,
  SUM(_sample_interval) AS tool_calls,
  COUNT(DISTINCT blob2) AS tools_used,
  SUM(IF(blob3 = 'shared', _sample_interval, 0)) AS calls_with_shared_key,
  MAX(timestamp) AS last_seen
FROM openroute_mcp
WHERE blob1 = 'tools/call' AND timestamp > NOW() - INTERVAL '30' DAY
GROUP BY visitor, country
ORDER BY tool_calls DESC
LIMIT 200
FORMAT JSON
