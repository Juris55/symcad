/**
 * electron-builder config for Azure Artifact Signing (formerly Trusted
 * Signing). Used only by `npm run build:win:azure`.
 *
 * Account identifiers are read from the environment, so nothing private is
 * committed. The values come from the Azure portal:
 *   AZURE_PUBLISHER_NAME        certificate subject, e.g. "CN=SymCad SIA, O=SymCad SIA, C=LV"
 *   AZURE_ENDPOINT              e.g. "https://weu.codesigning.azure.net/"
 *   AZURE_CODE_SIGNING_ACCOUNT  the Artifact Signing account name
 *   AZURE_CERTIFICATE_PROFILE   the certificate profile name
 * plus the GitHub/Azure login: AZURE_TENANT_ID, AZURE_CLIENT_ID,
 * AZURE_CLIENT_SECRET.
 */
const pkg = require('./package.json')

const required = {
  AZURE_PUBLISHER_NAME: 'publisherName',
  AZURE_ENDPOINT: 'endpoint',
  AZURE_CODE_SIGNING_ACCOUNT: 'codeSigningAccountName',
  AZURE_CERTIFICATE_PROFILE: 'certificateProfileName',
}
const missing = Object.keys(required).filter((name) => !process.env[name])
if (missing.length) {
  throw new Error(`Azure signing is not configured. Missing: ${missing.join(', ')}. See docs/security-lv.md.`)
}

module.exports = {
  ...pkg.build,
  win: {
    ...pkg.build.win,
    azureSignOptions: {
      publisherName: process.env.AZURE_PUBLISHER_NAME,
      endpoint: process.env.AZURE_ENDPOINT,
      codeSigningAccountName: process.env.AZURE_CODE_SIGNING_ACCOUNT,
      certificateProfileName: process.env.AZURE_CERTIFICATE_PROFILE,
    },
  },
}
