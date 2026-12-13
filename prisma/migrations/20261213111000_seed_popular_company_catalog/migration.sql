UPDATE "CareerPortal"
SET "canonicalUrl" = 'https://apply.careers.microsoft.com/'
WHERE "canonicalUrl" = 'https://careers.microsoft.com/'
  AND NOT EXISTS (
    SELECT 1
    FROM "CareerPortal"
    WHERE "canonicalUrl" = 'https://apply.careers.microsoft.com/'
  );

WITH catalog (slug, name, category, url, status, provider, provider_key) AS (
  VALUES
    ('google', 'Google', 'TOP_PRODUCT', 'https://www.google.com/about/careers/applications/', 'NEEDS_REVIEW', NULL, NULL),
    ('microsoft', 'Microsoft', 'TOP_PRODUCT', 'https://apply.careers.microsoft.com/', 'SUPPORTED', 'EIGHTFOLD', 'microsoft.com'),
    ('amazon', 'Amazon', 'TOP_PRODUCT', 'https://www.amazon.jobs/en/', 'SUPPORTED', 'CUSTOM', 'amazon-india'),
    ('apple', 'Apple', 'TOP_PRODUCT', 'https://jobs.apple.com/en-in/search', 'NEEDS_REVIEW', NULL, NULL),
    ('meta', 'Meta', 'TOP_PRODUCT', 'https://www.metacareers.com/jobs', 'NEEDS_REVIEW', NULL, NULL),
    ('adobe', 'Adobe', 'TOP_PRODUCT', 'https://careers.adobe.com/us/en', 'SUPPORTED', 'WORKDAY', 'adobe|wd5|external_experienced'),
    ('nvidia', 'NVIDIA', 'TOP_PRODUCT', 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite', 'SUPPORTED', 'WORKDAY', 'nvidia|wd5|NVIDIAExternalCareerSite'),
    ('salesforce', 'Salesforce', 'TOP_PRODUCT', 'https://www.salesforce.com/company/careers/jobs/', 'SUPPORTED', 'WORKDAY', 'salesforce|wd12|External_Career_Site'),
    ('oracle', 'Oracle', 'TOP_PRODUCT', 'https://careers.oracle.com/en/sites/jobsearch', 'SUPPORTED', 'ORACLE', 'eeho.fa.us2.oraclecloud.com|CX_45001|https://careers.oracle.com/en/sites/jobsearch'),
    ('uber', 'Uber', 'TOP_PRODUCT', 'https://www.uber.com/us/en/careers/', 'NEEDS_REVIEW', NULL, NULL),

    ('flipkart', 'Flipkart', 'MID_TIER_PRODUCT', 'https://www.flipkartcareers.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('swiggy', 'Swiggy', 'MID_TIER_PRODUCT', 'https://careers.swiggy.in/', 'SUPPORTED', 'SMARTRECRUITERS', 'Swiggy'),
    ('zomato', 'Zomato (Eternal)', 'MID_TIER_PRODUCT', 'https://www.eternal.com/careers/', 'NEEDS_REVIEW', NULL, NULL),
    ('razorpay', 'Razorpay', 'MID_TIER_PRODUCT', 'https://razorpay.com/careers/', 'SUPPORTED', 'GREENHOUSE', 'razorpaysoftwareprivatelimited'),
    ('phonepe', 'PhonePe', 'MID_TIER_PRODUCT', 'https://www.phonepe.com/careers/', 'NEEDS_REVIEW', NULL, NULL),
    ('meesho', 'Meesho', 'MID_TIER_PRODUCT', 'https://www.meesho.io/jobs', 'SUPPORTED', 'LEVER', 'meesho'),
    ('cred', 'CRED', 'MID_TIER_PRODUCT', 'https://careers.cred.club/', 'SUPPORTED', 'LEVER', 'cred'),
    ('freshworks', 'Freshworks', 'MID_TIER_PRODUCT', 'https://careers.smartrecruiters.com/Freshworks', 'SUPPORTED', 'SMARTRECRUITERS', 'Freshworks'),
    ('atlassian', 'Atlassian', 'MID_TIER_PRODUCT', 'https://www.atlassian.com/company/careers/all-jobs', 'SUPPORTED', 'CUSTOM', 'atlassian-india'),
    ('zoho', 'Zoho', 'MID_TIER_PRODUCT', 'https://careers.zohocorp.com/jobs/Careers', 'NEEDS_REVIEW', NULL, NULL),

    ('tcs', 'TCS', 'SERVICE_BASED', 'https://www.tcs.com/careers', 'NEEDS_REVIEW', NULL, NULL),
    ('infosys', 'Infosys', 'SERVICE_BASED', 'https://www.infosys.com/careers/', 'NEEDS_REVIEW', NULL, NULL),
    ('wipro', 'Wipro', 'SERVICE_BASED', 'https://careers.wipro.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('hcltech', 'HCLTech', 'SERVICE_BASED', 'https://careers.hcltech.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('tech-mahindra', 'Tech Mahindra', 'SERVICE_BASED', 'https://careers.techmahindra.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('cognizant', 'Cognizant', 'SERVICE_BASED', 'https://careers.cognizant.com/global-en/jobs/', 'NEEDS_REVIEW', NULL, NULL),
    ('accenture', 'Accenture', 'SERVICE_BASED', 'https://www.accenture.com/in-en/careers', 'SUPPORTED', 'WORKDAY', 'accenture|wd103|AccentureCareers'),
    ('capgemini', 'Capgemini', 'SERVICE_BASED', 'https://careers.capgemini.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('ltimindtree', 'LTIMindtree (LTM)', 'SERVICE_BASED', 'https://www.ltm.com/careers', 'NEEDS_REVIEW', NULL, NULL),
    ('mphasis', 'Mphasis', 'SERVICE_BASED', 'https://careers.mphasis.com/home.html', 'NEEDS_REVIEW', NULL, NULL),
    ('persistent-systems', 'Persistent Systems', 'SERVICE_BASED', 'https://careers.persistent.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('coforge', 'Coforge', 'SERVICE_BASED', 'https://careers.coforge.com/coforge/', 'NEEDS_REVIEW', NULL, NULL),
    ('hexaware', 'Hexaware', 'SERVICE_BASED', 'https://jobs.hexaware.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('cyient', 'Cyient', 'SERVICE_BASED', 'https://careers.cyient.com/cyient/', 'NEEDS_REVIEW', NULL, NULL),
    ('birlasoft', 'Birlasoft', 'SERVICE_BASED', 'https://jobs.birlasoft.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('zensar', 'Zensar', 'SERVICE_BASED', 'https://www.zensar.com/careers', 'SUPPORTED', 'ORACLE', 'fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com|CX_1|https://fa-etvl-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1'),
    ('sonata-software', 'Sonata Software', 'SERVICE_BASED', 'https://www.sonata-software.com/careers', 'NEEDS_REVIEW', NULL, NULL),
    ('deloitte-india', 'Deloitte India', 'SERVICE_BASED', 'https://southasiacareers.deloitte.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('ey', 'EY', 'SERVICE_BASED', 'https://careers.ey.com/ey/search/', 'NEEDS_REVIEW', NULL, NULL),
    ('pwc', 'PwC', 'SERVICE_BASED', 'https://www.pwc.in/careers.html', 'SUPPORTED', 'WORKDAY', 'pwc|wd3|Global_Experienced_Careers'),
    ('kpmg', 'KPMG', 'SERVICE_BASED', 'https://kpmg.com/in/en/careers.html', 'NEEDS_REVIEW', NULL, NULL),
    ('genpact', 'Genpact', 'SERVICE_BASED', 'https://www.genpact.com/careers', 'SUPPORTED', 'WORKDAY', 'genpact|wd108|External_Careers'),
    ('concentrix', 'Concentrix', 'SERVICE_BASED', 'https://careers.concentrix.com/', 'NEEDS_REVIEW', NULL, NULL),
    ('exl', 'EXL', 'SERVICE_BASED', 'https://www.exlservice.com/careers', 'SUPPORTED', 'ORACLE', 'fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com|CX_2|https://fa-ewjt-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2'),
    ('wns', 'WNS', 'SERVICE_BASED', 'https://www.wns.com/about-us/careers', 'NEEDS_REVIEW', NULL, NULL),
    ('dxc-technology', 'DXC Technology', 'SERVICE_BASED', 'https://careers.dxc.com/', 'SUPPORTED', 'WORKDAY', 'dxctechnology|wd1|DXCJobs'),
    ('ntt-data', 'NTT DATA', 'SERVICE_BASED', 'https://careers.nttdata.com/global/en', 'NEEDS_REVIEW', NULL, NULL),
    ('virtusa', 'Virtusa', 'SERVICE_BASED', 'https://www.virtusa.com/careers', 'NEEDS_REVIEW', NULL, NULL),
    ('epam', 'EPAM', 'SERVICE_BASED', 'https://careers.epam.com/en/jobs', 'NEEDS_REVIEW', NULL, NULL),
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
