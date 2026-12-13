UPDATE "CareerPortal"
SET
  "status" = 'SUPPORTED'::"PortalStatus",
  "provider" = 'ORACLE'::"PortalProvider",
  "providerKey" = 'ejgk.fa.em2.oraclecloud.com|CX_3001|https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3001'
WHERE "canonicalUrl" = 'https://kpmg.com/in/en/careers.html';
