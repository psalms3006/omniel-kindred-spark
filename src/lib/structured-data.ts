import {
  company,
  contactEmail,
  productPath,
  products,
  siteUrl,
  socialProfiles,
  teamMembers,
  type Product,
  type TeamMember,
} from "./omniel";

/**
 * Structured data for OMNIEL AI.
 *
 * Every field is either a confirmed company fact or content already published
 * on the site. Nothing here invents an address, RC number, founding date,
 * investor, price, rating or social profile.
 */

export const ORGANIZATION_ID = `${siteUrl}/#organization`;
export const WEBSITE_ID = `${siteUrl}/#website`;

const founder = teamMembers.find((member) => member.relationship === "Founder") ?? teamMembers[0]!;

function personSchema(member: TeamMember) {
  return {
    "@type": "Person",
    "@id": `${siteUrl}/about#${member.slug}`,
    name: member.name,
    jobTitle: member.role,
    description: member.tagline,
    url: `${siteUrl}/about`,
    worksFor: { "@id": ORGANIZATION_ID },
  };
}

export const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: company.brandName,
  legalName: company.legalName,
  alternateName: company.brandAlias,
  url: siteUrl,
  logo: {
    "@type": "ImageObject",
    url: `${siteUrl}/icon-512.png`,
    width: 512,
    height: 512,
  },
  email: contactEmail,
  description: company.description,
  sameAs: [socialProfiles.linkedin, socialProfiles.instagram, socialProfiles.x],
  founder: personSchema(founder),
  // The founder is named above; `member` lists the rest of the current core team.
  member: teamMembers
    .filter((member) => member.slug !== founder.slug)
    .map((member) => personSchema(member)),
  contactPoint: {
    "@type": "ContactPoint",
    email: contactEmail,
    contactType: "general enquiries",
    availableLanguage: "English",
  },
};

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  name: company.brandName,
  alternateName: company.brandAlias,
  url: siteUrl,
  description: company.description,
  inLanguage: "en",
  publisher: { "@id": ORGANIZATION_ID },
};

const organizationRef = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: company.brandName,
  legalName: company.legalName,
  url: siteUrl,
};

/**
 * NOVA is a launched beta, so it gets SoftwareApplication markup. The rest of
 * the ecosystem is still in development, so those pages get Product markup
 * without offers, ratings or reviews that do not exist.
 */
export function productSchema(product: Product) {
  const url = `${siteUrl}${productPath(product)}`;

  if (product.status === "In beta") {
    return {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "@id": `${url}#software`,
      name: product.name,
      description: product.summary,
      url,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Windows",
      inLanguage: "en",
      featureList: product.capabilities.map((capability) => capability.title),
      publisher: organizationRef,
    };
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    description: product.summary,
    url,
    brand: { "@type": "Brand", name: company.brandName },
    manufacturer: organizationRef,
  };
}

/** Schema for every product in the catalogue, keyed by slug. */
export const productSchemas = Object.fromEntries(
  products.map((product) => [product.slug, productSchema(product)]),
) as Record<Product["slug"], ReturnType<typeof productSchema>>;
