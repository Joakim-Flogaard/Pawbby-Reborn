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

## Groups

Your provider's groups can decide who gets in and who is an administrator. All settings are optional.

| Setting           | What it does                                                                                                    |
| :---------------- | :-------------------------------------------------------------------------------------------------------------- |
| **Admin group**   | Members become administrators and other users do not. This is updated at every login with your provider.       |
| **Allowed group** | Only members of this group and the admin group can log in with your provider. Password login is not affected.  |
| **Groups claim**  | Where your provider lists the groups. The default is `groups`.                                                |

Enter group names exactly as your provider sends them, including upper and lower case. If your provider has a separate `groups` scope, allow it for this client. Authentik sends groups by default. In Keycloak, add a *Group Membership* mapper with the claim name `groups` and turn off *Full group path*.

The first account always stays an administrator and cannot be deleted, so a wrong group name cannot lock you out. Its settings are used for notifications, MQTT and the litter box.

## Good to know

- **New users:** the account gets the name and email address from your provider, and the `USER` role unless they are in the admin group. If you delete a user, their next login creates a new account, so also remove their access at your provider.
- **Existing users:** every user links their own account from their profile page, after logging in with their password. Accounts are never matched by email address.
- **Sessions:** a login with your provider lasts 7 days. Group changes take effect at the next login with your provider, so within a week for users without a password. Users who also have a password can still log in with it, and then keep their last role. To remove their access completely, delete their account in Pawbby too. Logging out of Pawbby does not log you out of your provider.
- **Several addresses:** if you open the dashboard at more than one address, the login always continues at the dashboard URL. Password login works at every address, with one exception: after an SSO login over HTTPS, log out there before you log in over HTTP with the same hostname.
- **HTTP:** a provider without HTTPS works, but only use that on a network you trust.

## Troubleshooting

If the login page only says that the login failed, the server log shows why. Look for lines that start with `[OIDC]`.

- **The issuer does not match:** copy the issuer URL exactly as your provider shows it, including a slash at the end.
- **The ID token cannot be verified:** the provider must sign ID tokens with a key pair, for example RS256. In Authentik, select a *Signing Key* for the provider.
- **The certificate is not trusted:** certificates from your own certificate authority are not supported yet.
