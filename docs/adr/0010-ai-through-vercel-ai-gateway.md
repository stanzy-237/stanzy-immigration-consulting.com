# Every model call goes through Vercel AI Gateway, on a low-cost model

The Outils IA and the Assistant Stanzy read people's CVs, bank statements and employment letters.

We decided that every model call goes through Vercel AI Gateway, with zero data retention required, and that the default model is a low-cost one (Claude Haiku 5.5 when this was written), with reasoning off or low. When a provider fails, the Gateway falls back to the same model at another provider, not to a different model, so the output does not change with the outage. The model is named in one place so it can be changed without touching each tool. A User agrees, before their first import, that their files are read by an AI service that keeps nothing and trains on nothing, and imported files are deleted once the action is done.

We rejected calling a provider's SDK directly: the Gateway gives one bill, one place to see costs and failures, and provider fallback for free. The Assistant Stanzy is built with eve, Vercel's agent framework, on the same Gateway.
