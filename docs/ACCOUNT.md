# An account, for a build that has one

A build of this source (`npm run build`) has no account. What people save stays in their browser. `ACCOUNT` in `src/lib/about.js` is `null`, so no
sign-in is shown, `src/lib/account.js` does nothing, and the manifest has neither the permission nor the addresses for it.

The version SDD releases has one: `npm run release` builds it with what `account.json` says, and refuses while anything
there is empty. Nothing in that file is a secret. In that build, people see **Sign in with ORCID** after a save and in their
library, and what they save is also copied to their account.

## What it does when it's on

* The sign-in page is the account's own, in its own window. The Clipper never sees a password, and it holds no secret.
* Someone new may have to confirm an e-mail address in another tab. The sign-in they began then ends with
  `authentication_expired`, and the Clipper begins once more by itself.
* The library stays in the browser. Signing in copies what is there already. After that, what is added is copied in order, once,
  about a minute after it is saved, so a clip that is taken back at once never leaves.
* It is a copy: moving or removing something in the Clipper later doesn't change what is in the account.
* When the account can't be reached, nothing is lost. The next save, or **Try again**, sends what is waiting.

## What turning it on takes

1. **An account server** that speaks OpenID Connect as Keycloak does, and takes this library's changes in order at
   `POST <api>/api/v1/collections/ops`.
2. **A public client there** (Authorization Code with PKCE, no secret). Its redirect address is the one
   `chrome.identity.getRedirectURL()` gives, which has the extension's ID in it. An extension loaded from a folder gets an ID
   from where the folder is, so the build needs a fixed one: a store's, or a `key` in its manifest.
3. **`account.json`**, in the shape of `AccountConfig` in `src/lib/account.js`. `npm run release` puts it in the build, and adds the
   `identity` permission and the two addresses to the manifest. `ACCOUNT` in `src/lib/about.js` stays `null`; a test keeps it so.
4. **The promise to people.** [PRIVACY.md](../PRIVACY.md) says what is copied to SDD. For an account of your own, write your own.
   A build with an account has higher `TERMS` (`src/lib/consent.js`), so that everyone is asked again.
