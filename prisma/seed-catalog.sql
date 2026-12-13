UPDATE "CareerPortal"
SET "canonicalUrl" = 'https://apply.careers.microsoft.com/'
WHERE "canonicalUrl" = 'https://careers.microsoft.com/'
  AND NOT EXISTS (
    SELECT 1 FROM "CareerPortal"
    WHERE "canonicalUrl" = 'https://apply.careers.microsoft.com/'
  );

UPDATE "CareerPortal"
SET "canonicalUrl" = 'https://jobs.concentrix.com/'
WHERE "canonicalUrl" = 'https://careers.concentrix.com/'
  AND NOT EXISTS (
    SELECT 1 FROM "CareerPortal"
    WHERE "canonicalUrl" = 'https://jobs.concentrix.com/'
  );

WITH catalog (slug, name, category, url, status, provider, provider_key) AS (
  VALUES
    ('microsoft', 'Microsoft', 'TOP_PRODUCT', 'https://apply.careers.microsoft.com/', 'SUPPORTED', 'EIGHTFOLD', 'microsoft.com'),
    ('amazon', 'Amazon', 'TOP_PRODUCT', 'https://www.amazon.jobs/en/', 'SUPPORTED', 'CUSTOM', 'amazon-india'),
    ('adobe', 'Adobe', 'TOP_PRODUCT', 'https://careers.adobe.com/us/en', 'SUPPORTED', 'WORKDAY', 'adobe|wd5|external_experienced'),
    ('nvidia', 'NVIDIA', 'TOP_PRODUCT', 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite', 'SUPPORTED', 'WORKDAY', 'nvidia|wd5|NVIDIAExternalCareerSite'),
    ('salesforce', 'Salesforce', 'TOP_PRODUCT', 'https://www.salesforce.com/company/careers/jobs/', 'SUPPORTED', 'WORKDAY', 'salesforce|wd12|External_Career_Site'),
    ('oracle', 'Oracle', 'TOP_PRODUCT', 'https://careers.oracle.com/en/sites/jobsearch', 'SUPPORTED', 'ORACLE', 'eeho.fa.us2.oraclecloud.com|CX_45001|https://careers.oracle.com/en/sites/jobsearch'),
    ('micron', 'Micron', 'TOP_PRODUCT', 'https://careers.micron.com/', 'SUPPORTED', 'WORKDAY', 'micron|wd1|External'),

    ('swiggy', 'Swiggy', 'MID_TIER_PRODUCT', 'https://careers.swiggy.in/', 'SUPPORTED', 'SMARTRECRUITERS', 'Swiggy'),
    ('razorpay', 'Razorpay', 'MID_TIER_PRODUCT', 'https://razorpay.com/careers/', 'SUPPORTED', 'GREENHOUSE', 'razorpaysoftwareprivatelimited'),
    ('meesho', 'Meesho', 'MID_TIER_PRODUCT', 'https://www.meesho.io/jobs', 'SUPPORTED', 'LEVER', 'meesho'),
    ('cred', 'CRED', 'MID_TIER_PRODUCT', 'https://careers.cred.club/', 'SUPPORTED', 'LEVER', 'cred'),
    ('freshworks', 'Freshworks', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Freshworks', 'SUPPORTED', 'SMARTRECRUITERS', 'Freshworks'),
    ('atlassian', 'Atlassian', 'MID_TIER_PRODUCT', 'https://www.atlassian.com/company/careers/all-jobs', 'SUPPORTED', 'CUSTOM', 'atlassian-india'),
    ('cadence', 'Cadence', 'MID_TIER_PRODUCT', 'https://www.cadence.com/en_US/home/company/life-at-cadence/careers.html', 'SUPPORTED', 'WORKDAY', 'cadence|wd1|External_Careers'),
    ('paytm', 'Paytm', 'MID_TIER_PRODUCT', 'https://paytm.com/careers', 'SUPPORTED', 'LEVER', 'paytm'),
    ('inmobi', 'InMobi', 'MID_TIER_PRODUCT', 'https://www.inmobi.com/company/careers', 'SUPPORTED', 'GREENHOUSE', 'inmobi'),
    ('zeta', 'Zeta', 'MID_TIER_PRODUCT', 'https://www.zeta.tech/in/careers', 'SUPPORTED', 'LEVER', 'zeta'),
    ('highradius', 'HighRadius', 'MID_TIER_PRODUCT', 'https://www.highradius.com/careers/', 'SUPPORTED', 'GREENHOUSE', 'highradius'),
    ('groww', 'Groww', 'MID_TIER_PRODUCT', 'https://groww.in/careers', 'SUPPORTED', 'GREENHOUSE', 'groww'),
    ('sarvam-ai', 'Sarvam AI', 'MID_TIER_PRODUCT', 'https://www.sarvam.ai/careers', 'SUPPORTED', 'ASHBY', 'sarvam'),
    ('tekion', 'Tekion', 'MID_TIER_PRODUCT', 'https://tekion.com/careers', 'SUPPORTED', 'ASHBY', 'tekion'),
    ('qualcomm', 'Qualcomm', 'TOP_PRODUCT', 'https://qualcomm.eightfold.ai/careers', 'SUPPORTED', 'EIGHTFOLD', 'qualcomm.eightfold.ai|qualcomm.com'),
    ('paypal', 'PayPal', 'TOP_PRODUCT', 'https://paypal.eightfold.ai/careers', 'SUPPORTED', 'EIGHTFOLD', 'paypal.eightfold.ai|paypal.com'),
    ('databricks', 'Databricks', 'MID_TIER_PRODUCT', 'https://www.databricks.com/company/careers/open-positions', 'SUPPORTED', 'GREENHOUSE', 'databricks'),
    ('okta', 'Okta', 'MID_TIER_PRODUCT', 'https://www.okta.com/company/careers/', 'SUPPORTED', 'GREENHOUSE', 'okta'),
    ('mongodb', 'MongoDB', 'MID_TIER_PRODUCT', 'https://www.mongodb.com/careers/job/', 'SUPPORTED', 'GREENHOUSE', 'mongodb'),
    ('zscaler', 'Zscaler', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/zscaler', 'SUPPORTED', 'GREENHOUSE', 'zscaler'),
    ('pure-storage', 'Pure Storage', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/purestorage', 'SUPPORTED', 'GREENHOUSE', 'purestorage'),
    ('rubrik', 'Rubrik', 'MID_TIER_PRODUCT', 'https://www.rubrik.com/company/careers', 'SUPPORTED', 'GREENHOUSE', 'rubrik'),
    ('pubmatic', 'PubMatic', 'MID_TIER_PRODUCT', 'https://pubmatic.com/job/', 'SUPPORTED', 'GREENHOUSE', 'pubmatic'),
    ('glance', 'Glance', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/glance', 'SUPPORTED', 'GREENHOUSE', 'glance'),
    ('zenoti', 'Zenoti', 'MID_TIER_PRODUCT', 'https://job-boards.greenhouse.io/zenoti', 'SUPPORTED', 'GREENHOUSE', 'zenoti'),
    ('hevo-data', 'Hevo Data', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/hevodata', 'SUPPORTED', 'LEVER', 'hevodata'),
    ('mindtickle', 'MindTickle', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/mindtickle', 'SUPPORTED', 'LEVER', 'mindtickle'),
    ('acceldata', 'Acceldata', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/acceldata', 'SUPPORTED', 'LEVER', 'acceldata'),
    ('dozee', 'Dozee', 'MID_TIER_PRODUCT', 'https://jobs.lever.co/dozee', 'SUPPORTED', 'LEVER', 'dozee'),
    ('wise', 'Wise', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Wise', 'SUPPORTED', 'SMARTRECRUITERS', 'wise'),
    ('ptc', 'PTC', 'MID_TIER_PRODUCT', 'https://www.ptc.com/en/careers', 'SUPPORTED', 'WORKDAY', 'ptc|wd1|PTC'),
    ('sanofi', 'Sanofi', 'MID_TIER_PRODUCT', 'https://jobs.sanofi.com/', 'SUPPORTED', 'WORKDAY', 'sanofi|wd3|SanofiCareers'),
    ('astrazeneca', 'AstraZeneca', 'MID_TIER_PRODUCT', 'https://astrazeneca.eightfold.ai/careers', 'SUPPORTED', 'EIGHTFOLD', 'astrazeneca.eightfold.ai|astrazeneca.com'),
    ('unilever', 'Unilever', 'MID_TIER_PRODUCT', 'https://careers.unilever.com/', 'SUPPORTED', 'WORKDAY', 'unilever|wd3|Unilever_Experienced_Professionals'),

    ('accenture', 'Accenture', 'SERVICE_BASED', 'https://www.accenture.com/in-en/careers', 'SUPPORTED', 'WORKDAY', 'accenture|wd103|AccentureCareers'),
    ('thomson-reuters', 'Thomson Reuters', 'SERVICE_BASED', 'https://careers.thomsonreuters.com/', 'SUPPORTED', 'WORKDAY', 'thomsonreuters|wd5|External_Career_Site'),
    ('barclays', 'Barclays', 'SERVICE_BASED', 'https://search.jobs.barclays/', 'SUPPORTED', 'WORKDAY', 'barclays|wd3|External_Career_Site_Barclays'),
    ('invesco', 'Invesco', 'SERVICE_BASED', 'https://careers.invesco.com/', 'SUPPORTED', 'WORKDAY', 'invesco|wd1|IVZ'),
    ('blackrock', 'BlackRock', 'SERVICE_BASED', 'https://careers.blackrock.com/', 'SUPPORTED', 'WORKDAY', 'blackrock|wd1|BlackRock_Professional'),
    ('vodafone', 'Vodafone', 'SERVICE_BASED', 'https://jobs.vodafone.com/careers', 'SUPPORTED', 'EIGHTFOLD', 'jobs.vodafone.com|vodafone.com'),
    ('morgan-stanley', 'Morgan Stanley', 'SERVICE_BASED', 'https://morganstanley.eightfold.ai/careers', 'SUPPORTED', 'EIGHTFOLD', 'morganstanley.eightfold.ai|morganstanley.com'),
    ('startek', 'Startek', 'SERVICE_BASED', 'https://www.startek.com/careers', 'SUPPORTED', 'ORACLE', 'fa-evuf-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://fa-evuf-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1'),
    ('synechron', 'Synechron', 'SERVICE_BASED', 'https://www.synechron.com/careers', 'SUPPORTED', 'WORKDAY', 'synechron|wd1|SynechronCareers'),
    ('hpe', 'HPE', 'SERVICE_BASED', 'https://careers.hpe.com/', 'SUPPORTED', 'WORKDAY', 'hpe|wd5|Jobsathpe'),
    ('gartner', 'Gartner', 'SERVICE_BASED', 'https://jobs.gartner.com/', 'SUPPORTED', 'WORKDAY', 'gartner|wd5|EXT'),
    ('nielseniq', 'NielsenIQ', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/NielsenIQ', 'SUPPORTED', 'SMARTRECRUITERS', 'NielsenIQ'),
    ('experian', 'Experian', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Experian', 'SUPPORTED', 'SMARTRECRUITERS', 'Experian'),
    ('citi', 'Citi', 'SERVICE_BASED', 'https://jobs.citi.com/', 'SUPPORTED', 'WORKDAY', 'citi|wd5|2'),
    ('jpmorgan-chase', 'JPMorgan Chase', 'SERVICE_BASED', 'https://www.jpmorganchase.com/careers', 'SUPPORTED', 'ORACLE', 'jpmc.fa.oraclecloud.com|CX_1001|https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001'),
    ('mastercard', 'Mastercard', 'SERVICE_BASED', 'https://careers.mastercard.com/', 'SUPPORTED', 'WORKDAY', 'mastercard|wd1|CorporateCareers'),
    ('sp-global', 'S&P Global', 'SERVICE_BASED', 'https://careers.spglobal.com/', 'SUPPORTED', 'WORKDAY', 'spgi|wd5|SPGI_Careers'),
    ('ntt-global-data-centers', 'NTT Global Data Centers', 'SERVICE_BASED', 'https://careers.nttdata.com/', 'SUPPORTED', 'WORKDAY', 'nttglobaldatacenters|wd501|External'),
    ('hexaware', 'Hexaware', 'SERVICE_BASED', 'https://jobs.hexaware.com/', 'SUPPORTED', 'ORACLE', 'fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://jobs.hexaware.com/'),
    ('concentrix', 'Concentrix', 'SERVICE_BASED', 'https://jobs.concentrix.com/', 'SUPPORTED', 'WORKDAY', 'cnx|wd1|external_global'),
    ('sutherland', 'Sutherland', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Sutherland', 'SUPPORTED', 'SMARTRECRUITERS', 'Sutherland'),
    ('capco', 'Capco', 'SERVICE_BASED', 'https://boards.greenhouse.io/capco', 'SUPPORTED', 'GREENHOUSE', 'capco'),
    ('hitachi', 'Hitachi', 'SERVICE_BASED', 'https://careers.hitachi.com/', 'SUPPORTED', 'WORKDAY', 'hitachi|wd1|hitachi'),
    ('unisys', 'Unisys', 'SERVICE_BASED', 'https://www.unisys.com/careers/', 'SUPPORTED', 'WORKDAY', 'unisys|wd5|External'),
    ('fractal', 'Fractal', 'SERVICE_BASED', 'https://fractal.ai/careers/', 'SUPPORTED', 'WORKDAY', 'fractal|wd1|Careers'),
    ('sigmoid', 'Sigmoid', 'SERVICE_BASED', 'https://boards.greenhouse.io/sigmoid', 'SUPPORTED', 'GREENHOUSE', 'sigmoid'),
    ('endava', 'Endava', 'SERVICE_BASED', 'https://careers.smartrecruiters.com/Endava', 'SUPPORTED', 'SMARTRECRUITERS', 'Endava'),
    ('quantiphi', 'Quantiphi', 'SERVICE_BASED', 'https://quantiphi.com/careers/', 'SUPPORTED', 'WORKDAY', 'quantiphi|wd1|Careers_at_Quantiphi'),
    ('zensar', 'Zensar', 'SERVICE_BASED', 'https://www.zensar.com/careers', 'SUPPORTED', 'ORACLE', 'fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1'),
    ('pwc', 'PwC', 'SERVICE_BASED', 'https://www.pwc.in/careers.html', 'SUPPORTED', 'WORKDAY', 'pwc|wd3|Global_Experienced_Careers'),
    ('kpmg', 'KPMG', 'SERVICE_BASED', 'https://kpmg.com/in/en/careers.html', 'SUPPORTED', 'ORACLE', 'ejgk.fa.em2.oraclecloud.com|CX_3001|https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3001'),
    ('genpact', 'Genpact', 'SERVICE_BASED', 'https://www.genpact.com/careers', 'SUPPORTED', 'WORKDAY', 'genpact|wd108|External_Careers'),
    ('exl', 'EXL', 'SERVICE_BASED', 'https://www.exlservice.com/careers', 'SUPPORTED', 'ORACLE', 'fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com|CX_2|https://fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2'),
    ('dxc-technology', 'DXC Technology', 'SERVICE_BASED', 'https://careers.dxc.com/', 'SUPPORTED', 'WORKDAY', 'dxctechnology|wd1|DXCJobs'),
    ('kyndryl', 'Kyndryl', 'SERVICE_BASED', 'https://www.kyndryl.com/us/en/careers', 'SUPPORTED', 'WORKDAY', 'kyndryl|wd5|KyndrylProfessionalCareers')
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
  catalog.status::"PortalStatus",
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
SELECT DISTINCT users."userId", portal."id", company."name"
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
  'micron', 'cadence', 'paytm', 'inmobi', 'zeta', 'highradius', 'groww',
  'sarvam-ai', 'tekion', 'startek', 'synechron', 'hpe', 'gartner',
  'nielseniq', 'experian', 'citi', 'jpmorgan-chase', 'mastercard',
  'sp-global', 'ntt-global-data-centers',
  'kyndryl', 'qualcomm', 'paypal', 'databricks', 'okta', 'mongodb',
  'zscaler', 'pure-storage', 'rubrik', 'pubmatic', 'glance', 'zenoti',
  'hevo-data', 'mindtickle', 'acceldata', 'dozee', 'wise', 'ptc',
  'sanofi', 'astrazeneca', 'unilever', 'thomson-reuters', 'barclays',
  'invesco', 'blackrock', 'vodafone', 'morgan-stanley'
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
    'micron', 'cadence', 'paytm', 'inmobi', 'zeta', 'highradius', 'groww',
    'sarvam-ai', 'tekion', 'startek', 'synechron', 'hpe', 'gartner',
    'nielseniq', 'experian', 'citi', 'jpmorgan-chase', 'mastercard',
    'sp-global', 'ntt-global-data-centers',
    'kyndryl', 'qualcomm', 'paypal', 'databricks', 'okta', 'mongodb',
    'zscaler', 'pure-storage', 'rubrik', 'pubmatic', 'glance', 'zenoti',
    'hevo-data', 'mindtickle', 'acceldata', 'dozee', 'wise', 'ptc',
    'sanofi', 'astrazeneca', 'unilever', 'thomson-reuters', 'barclays',
    'invesco', 'blackrock', 'vodafone', 'morgan-stanley'
  );

DELETE FROM "Company"
WHERE "slug" NOT IN (
  'microsoft', 'amazon', 'adobe', 'nvidia', 'salesforce', 'oracle',
  'swiggy', 'razorpay', 'meesho', 'cred', 'freshworks', 'atlassian',
  'accenture', 'hexaware', 'concentrix', 'sutherland', 'capco',
  'hitachi', 'unisys', 'fractal', 'sigmoid', 'endava', 'quantiphi',
  'zensar', 'pwc', 'kpmg', 'genpact', 'exl', 'dxc-technology',
  'micron', 'cadence', 'paytm', 'inmobi', 'zeta', 'highradius', 'groww',
  'sarvam-ai', 'tekion', 'startek', 'synechron', 'hpe', 'gartner',
  'nielseniq', 'experian', 'citi', 'jpmorgan-chase', 'mastercard',
  'sp-global', 'ntt-global-data-centers',
  'kyndryl', 'qualcomm', 'paypal', 'databricks', 'okta', 'mongodb',
  'zscaler', 'pure-storage', 'rubrik', 'pubmatic', 'glance', 'zenoti',
  'hevo-data', 'mindtickle', 'acceldata', 'dozee', 'wise', 'ptc',
  'sanofi', 'astrazeneca', 'unilever', 'thomson-reuters', 'barclays',
  'invesco', 'blackrock', 'vodafone', 'morgan-stanley'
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