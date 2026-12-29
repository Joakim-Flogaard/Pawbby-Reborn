# Single Sign-On (OIDC)

Pawbby Reborn can let users log in with an OpenID Connect provider, such as Authentik, Authelia, Keycloak or Pocket ID. It is off by default. Logging in with a password always stays available.

## Setup

1. **In Pawbby:** log in as an administrator and open **Settings → Single Sign-On (OIDC)**. Check that the **Dashboard URL** is the address you use to open the dashboard, and copy the **Callback URL**.
2. **At your provider:** create a confidential OAuth2/OIDC client with that callback URL. In Authentik, this is an application with an *OAuth2/OpenID Provider*, and the callback URL is the *strict redirect URI*.
3. **In Pawbby:** enter the issuer URL, client ID and client secret from your provider. Click **Test Connection**, check that **Enable Single Sign-On** is on, and save.
4. Open your profile page and click **Link account**. From then on, you can use the new button on the login page.

Other people in your household do not need to do anything: they get an account with the first login. Turn off **Create user accounts automatically** if you do not trust everyone who can log in at your provider.

| Provider  | Issuer URL                                                |
| :-------- | :-------------------------------------------------------- |
| Authentik | `https://auth.example.com/application/o/<application>/`   |
| Authelia  | `https://auth.example.com`                                |
| Keycloak  | `https://auth.example.com/realms/<realm>`                 |

## Good to know

- **New users:** the account gets the name and email address from your provider, and the `USER` role. If you delete a user, their next login creates a new account, so also remove their access at your provider.
- **Existing users:** every user links their own account from their profile page, after logging in with their password. Accounts are never matched by email address.
- **Sessions:** a login with your provider lasts 7 days. Logging out of Pawbby does not log you out of your provider.
- **Several addresses:** if you open the dashboard at more than one address, the login always continues at the dashboard URL. Password login works at every address, with one exception: after an SSO login over HTTPS, log out there before you log in over HTTP with the same hostname.
- **HTTP:** a provider without HTTPS works, but only use that on a network you trust.

## Troubleshooting

If the login page only says that the login failed, the server log shows why. Look for lines that start with `[OIDC]`.

- **The issuer does not match:** copy the issuer URL exactly as your provider shows it, including a slash at the end.
- **The ID token cannot be verified:** the provider must sign ID tokens with a key pair, for example RS256. In Authentik, select a *Signing Key* for the provider.
- **The certificate is not trusted:** certificates from your own certificate authority are not supported yet.
