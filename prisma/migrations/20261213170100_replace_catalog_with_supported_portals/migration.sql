UPDATE "CareerPortal"
SET "canonicalUrl" = 'https://jobs.concentrix.com/'
WHERE "canonicalUrl" = 'https://careers.concentrix.com/'
  AND NOT EXISTS (
    SELECT 1
    FROM "CareerPortal"
    WHERE "canonicalUrl" = 'https://jobs.concentrix.com/'
  );

WITH catalog (slug, name, category, url, provider, provider_key) AS (
  VALUES
    ('microsoft', 'Microsoft', 'TOP_PRODUCT', 'https://apply.careers.microsoft.com/', 'EIGHTFOLD', 'microsoft.com'),
    ('amazon', 'Amazon', 'TOP_PRODUCT', 'https://www.amazon.jobs/en/', 'CUSTOM', 'amazon-india'),
    ('adobe', 'Adobe', 'TOP_PRODUCT', 'https://careers.adobe.com/us/en', 'WORKDAY', 'adobe|wd5|external_experienced'),
    ('nvidia', 'NVIDIA', 'TOP_PRODUCT', 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite', 'WORKDAY', 'nvidia|wd5|NVIDIAExternalCareerSite'),
    ('salesforce', 'Salesforce', 'TOP_PRODUCT', 'https://www.salesforce.com/company/careers/jobs/', 'WORKDAY', 'salesforce|wd12|External_Career_Site'),
    ('oracle', 'Oracle', 'TOP_PRODUCT', 'https://careers.oracle.com/en/sites/jobsearch', 'ORACLE', 'eeho.fa.us2.oraclecloud.com|CX_45001|https://careers.oracle.com/en/sites/jobsearch'),
    ('swiggy', 'Swiggy', 'MID_TIER_PRODUCT', 'https://careers.swiggy.in/', 'SMARTRECRUITERS', 'Swiggy'),
    ('razorpay', 'Razorpay', 'MID_TIER_PRODUCT', 'https://razorpay.com/careers/', 'GREENHOUSE', 'razorpaysoftwareprivatelimited'),
    ('meesho', 'Meesho', 'MID_TIER_PRODUCT', 'https://www.meesho.io/jobs', 'LEVER', 'meesho'),
    ('cred', 'CRED', 'MID_TIER_PRODUCT', 'https://careers.cred.club/', 'LEVER', 'cred'),
    ('freshworks', 'Freshworks', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Freshworks', 'SMARTRECRUITERS', 'Freshworks'),
    ('atlassian', 'Atlassian', 'MID_TIER_PRODUCT', 'https://www.atlassian.com/company/careers/all-jobs', 'CUSTOM', 'atlassian-india'),
    ('accenture', 'Accenture', 'SERVICE_BASED', 'https://www.accenture.com/in-en/careers', 'WORKDAY', 'accenture|wd103|AccentureCareers'),
    ('hexaware', 'Hexaware', 'SERVICE_BASED', 'https://jobs.hexaware.com/', 'ORACLE', 'fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://jobs.hexaware.com/'),
    ('concentrix', 'Concentrix', 'SERVICE_BASED', 'https://jobs.concentrix.com/', 'WORKDAY', 'cnx|wd1|external_global'),
    ('sutherland', 'Sutherland', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Sutherland', 'SMARTRECRUITERS', 'Sutherland'),
    ('capco', 'Capco', 'SERVICE_BASED', 'https://boards.greenhouse.io/capco', 'GREENHOUSE', 'capco'),
    ('hitachi', 'Hitachi', 'SERVICE_BASED', 'https://careers.hitachi.com/', 'WORKDAY', 'hitachi|wd1|hitachi'),
    ('unisys', 'Unisys', 'SERVICE_BASED', 'https://www.unisys.com/careers/', 'WORKDAY', 'unisys|wd5|External'),
    ('fractal', 'Fractal', 'SERVICE_BASED', 'https://fractal.ai/careers/', 'WORKDAY', 'fractal|wd1|Careers'),
    ('sigmoid', 'Sigmoid', 'SERVICE_BASED', 'https://boards.greenhouse.io/sigmoid', 'GREENHOUSE', 'sigmoid'),
    ('endava', 'Endava', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Endava', 'SMARTRECRUITERS', 'Endava'),
    ('quantiphi', 'Quantiphi', 'SERVICE_BASED', 'https://quantiphi.com/careers/', 'WORKDAY', 'quantiphi|wd1|Careers_at_Quantiphi'),
    ('zensar', 'Zensar', 'SERVICE_BASED', 'https://www.zensar.com/careers', 'ORACLE', 'fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1'),
    ('pwc', 'PwC', 'SERVICE_BASED', 'https://www.pwc.in/careers.html', 'WORKDAY', 'pwc|wd3|Global_Experienced_Careers'),
    ('kpmg', 'KPMG', 'SERVICE_BASED', 'https://kpmg.com/in/en/careers.html', 'ORACLE', 'ejgk.fa.em2.oraclecloud.com|CX_3001|https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3001'),
    ('genpact', 'Genpact', 'SERVICE_BASED', 'https://www.genpact.com/careers', 'WORKDAY', 'genpact|wd108|External_Careers'),
    ('exl', 'EXL', 'SERVICE_BASED', 'https://www.exlservice.com/careers', 'ORACLE', 'fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com|CX_2|https://fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2'),
    ('dxc-technology', 'DXC Technology', 'SERVICE_BASED', 'https://careers.dxc.com/', 'WORKDAY', 'dxctechnology|wd1|DXCJobs'),
    ('kyndryl', 'Kyndryl', 'SERVICE_BASED', 'https://www.kyndryl.com/us/en/careers', 'WORKDAY', 'kyndryl|wd5|KyndrylProfessionalCareers')
),
companies AS (
  INSERT INTO "Company" ("id", "slug", "name", "category")
  SELECT gen_random_uuid()::text, slug, name, category::"CompanyCategory"
  FROM catalog
  ON CONFLICT ("slug") DO UPDATE
    SET "name" = EXCLUDED."name",
        "category" = EXCLUDED."category"
  RETURNING "id", "slug"
)
INSERT INTO "CareerPortal" (
  "id",
  "canonicalUrl",
  "companyId",
  "status",
  "provider",
  "providerKey"
)
SELECT
  gen_random_uuid()::text,
  catalog.url,
  companies."id",
  'SUPPORTED'::"PortalStatus",
  catalog.provider::"PortalProvider",
  catalog.provider_key
FROM catalog
JOIN companies ON companies."slug" = catalog.slug
ON CONFLICT ("canonicalUrl") DO UPDATE
  SET "companyId" = EXCLUDED."companyId",
      "status" = EXCLUDED."status",
      "provider" = EXCLUDED."provider",
      "providerKey" = EXCLUDED."providerKey";

INSERT INTO "PrivatePortalEntry" ("userId", "portalId", "companyName")
SELECT DISTINCT
  users."userId",
  portal."id",
  company."name"
FROM "CareerPortal" portal
JOIN "Company" company ON company."id" = portal."companyId"
JOIN (
  SELECT "userId", "portalId" FROM "PortalFollow"
  UNION
  SELECT "userId", "portalId" FROM "QuickSearchPortal"
) users ON users."portalId" = portal."id"
WHERE company."slug" NOT IN (
  'microsoft', 'amazon', 'adobe', 'nvidia', 'salesforce', 'oracle',
  'swiggy', 'razorpay', 'meesho', 'cred', 'freshworks', 'atlassian',
  'accenture', 'hexaware', 'concentrix', 'sutherland', 'capco',
  'hitachi', 'unisys', 'fractal', 'sigmoid', 'endava', 'quantiphi',
  'zensar', 'pwc', 'kpmg', 'genpact', 'exl', 'dxc-technology',
  'kyndryl'
)
ON CONFLICT ("userId", "portalId") DO NOTHING;

UPDATE "CareerPortal" portal
SET "companyId" = NULL
FROM "Company" company
WHERE portal."companyId" = company."id"
  AND company."slug" NOT IN (
    'microsoft', 'amazon', 'adobe', 'nvidia', 'salesforce', 'oracle',
    'swiggy', 'razorpay', 'meesho', 'cred', 'freshworks', 'atlassian',
    'accenture', 'hexaware', 'concentrix', 'sutherland', 'capco',
    'hitachi', 'unisys', 'fractal', 'sigmoid', 'endava', 'quantiphi',
    'zensar', 'pwc', 'kpmg', 'genpact', 'exl', 'dxc-technology',
    'kyndryl'
  );

DELETE FROM "Company"
WHERE "slug" NOT IN (
  'microsoft', 'amazon', 'adobe', 'nvidia', 'salesforce', 'oracle',
  'swiggy', 'razorpay', 'meesho', 'cred', 'freshworks', 'atlassian',
  'accenture', 'hexaware', 'concentrix', 'sutherland', 'capco',
  'hitachi', 'unisys', 'fractal', 'sigmoid', 'endava', 'quantiphi',
  'zensar', 'pwc', 'kpmg', 'genpact', 'exl', 'dxc-technology',
  'kyndryl'
);

DELETE FROM "CareerPortal" portal
WHERE portal."companyId" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "PrivatePortalEntry" entry
    WHERE entry."portalId" = portal."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "PortalFollow" follow
    WHERE follow."portalId" = portal."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "QuickSearchPortal" selection
    WHERE selection."portalId" = portal."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "JobPosting" job
    WHERE job."portalId" = portal."id"
  )
  AND NOT EXISTS (
    SELECT 1 FROM "JobSearchPortalRun" run
    WHERE run."portalId" = portal."id"
  );
