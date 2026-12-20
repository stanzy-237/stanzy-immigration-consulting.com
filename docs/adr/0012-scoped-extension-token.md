# The Extension Stanzy Jobs signs in with a scoped, revocable token

The Extension Stanzy Jobs runs in a User's browser on other sites and must act on their Stanzy account: save a posting, spend credits, start a CV in the background. It can't use the site's session cookie from another site, and it must never see a password.

We decided that the User signs in on the Stanzy site from a page the extension opens, and the site then hands the extension a Jeton d'extension: it can only act on Stanzy Jobs (save an Offre d'emploi, start a Candidature's generation, read its result), lasts about 30 days, is stored hashed on our side, and is revoked from « Mon espace ». The extension sends only the text the User selected or copied and the page's address, when the User acts; it never reads pages on its own.

We rejected keeping the extension signed in through the site's full session, which would give any bug in it the User's whole account, and a long-lived API key, which can't be revoked per device. This is a trust boundary: it is reviewed with the `security-audit` skill under `docs/agents/security.md`.
