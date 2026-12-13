UPDATE "CareerPortal" AS portal
SET
  "status" = 'SUPPORTED',
  "provider" = 'SMARTRECRUITERS',
  "providerKey" = 'Freshworks'
FROM "Company" AS company
WHERE portal."companyId" = company."id"
  AND company."slug" = 'freshworks';
