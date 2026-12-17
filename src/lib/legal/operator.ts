export interface OperatorInfo {
  fullName: string;
  address: string;
  email: string;
  phone: string;
  businessDetails: string;
  hostingProvider: string;
  logRetention: string;
}

export const OPERATOR_INFO: OperatorInfo = {
  fullName:
    process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() ||
    '[VOLLSTÄNDIGER NAME / FIRMA]',
  address:
    process.env.NEXT_PUBLIC_OPERATOR_ADDRESS?.trim() ||
    '[LADUNGSFÄHIGE ANSCHRIFT / SITZ, PLZ ORT, ÖSTERREICH]',
  email:
    process.env.NEXT_PUBLIC_OPERATOR_EMAIL?.trim() || '[E-MAIL-ADRESSE]',
  phone:
    process.env.NEXT_PUBLIC_OPERATOR_PHONE?.trim() ||
    '[TELEFONNUMMER, OPTIONAL / FALLS VORHANDEN]',
  businessDetails:
    process.env.NEXT_PUBLIC_OPERATOR_BUSINESS?.trim() ||
    '[NUR BEI KOMMERZIELLER/GEWERBLICHER NUTZUNG: RECHTSFORM, FIRMENBUCHNUMMER, FIRMENBUCHGERICHT, UID-NUMMER, GEWERBEBEHÖRDE, KAMMERZUGEHÖRIGKEIT]',
  hostingProvider:
    process.env.NEXT_PUBLIC_HOSTING_PROVIDER?.trim() ||
    '[HOSTING-ANBIETER / SERVER-STANDORT, Z.B. EIGENER SERVER IN ÖSTERREICH]',
  logRetention:
    process.env.NEXT_PUBLIC_LOG_RETENTION?.trim() ||
    '[SPEICHERDAUER DER WEBSERVER-/PROXY-LOGS, Z.B. 7–14 TAGE]',
};

export function hasOperatorPlaceholders(): boolean {
  return [
    OPERATOR_INFO.fullName,
    OPERATOR_INFO.address,
    OPERATOR_INFO.email,
    OPERATOR_INFO.hostingProvider,
    OPERATOR_INFO.logRetention,
  ].some((v) => v.includes('['));
}
