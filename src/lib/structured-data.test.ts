import { describe, expect, it } from "vitest";
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  organizationSchema,
  productSchema,
  productSchemas,
  websiteSchema,
} from "./structured-data";
import { company, contactEmail, products, siteUrl, socialProfiles, teamMembers } from "./omniel";

describe("organizationSchema", () => {
  it("uses the registered legal name and brand consistently", () => {
    expect(organizationSchema["@type"]).toBe("Organization");
    expect(organizationSchema.name).toBe("OMNIEL AI");
    expect(organizationSchema.legalName).toBe("OMNIEL AI LIMITED");
    expect(organizationSchema.alternateName).toBe("OMNIEL");
    expect(organizationSchema["@id"]).toBe(ORGANIZATION_ID);
    expect(organizationSchema.url).toBe(siteUrl);
    expect(organizationSchema.email).toBe(contactEmail);
  });

  it("lists all canonical social profiles in sameAs", () => {
    expect(organizationSchema.sameAs).toEqual([
      socialProfiles.linkedin,
      socialProfiles.instagram,
      socialProfiles.x,
    ]);
  });

  it("names the founder and the rest of the core team", () => {
    expect(organizationSchema.founder.name).toBe("Samuel Asagwara");
    expect(organizationSchema.founder.jobTitle).toBe("Founder / AI Engineer");
    const members = organizationSchema.member.map((m) => m.name);
    expect(members).toEqual(["Jerry Enyi", "Wisdom Ehirim", "Uzomba Chika"]);
    expect(members).toHaveLength(teamMembers.length - 1);
    for (const person of [organizationSchema.founder, ...organizationSchema.member]) {
      expect(person["@type"]).toBe("Person");
      expect(person.worksFor).toEqual({ "@id": ORGANIZATION_ID });
    }
  });

  it("does not invent an address, RC number, founding date or funding figure", () => {
    const raw = JSON.stringify(organizationSchema);
    expect(raw).not.toMatch(/address|taxID|vatID|foundingDate|funding|pre-revenue/i);
    expect(company.registration.country).toBe("Nigeria");
  });
});

describe("websiteSchema", () => {
  it("connects the website back to the organization", () => {
    expect(websiteSchema["@type"]).toBe("WebSite");
    expect(websiteSchema["@id"]).toBe(WEBSITE_ID);
    expect(websiteSchema.url).toBe(siteUrl);
    expect(websiteSchema.publisher).toEqual({ "@id": ORGANIZATION_ID });
  });
});

describe("productSchema", () => {
  it("gives NOVA SoftwareApplication markup with the right canonical URL", () => {
    const nova = products.find((p) => p.slug === "nova")!;
    const schema = productSchema(nova);
    expect(schema["@type"]).toBe("SoftwareApplication");
    expect(schema.url).toBe(`${siteUrl}/nova`);
    expect(schema.operatingSystem).toBe("Windows");
    expect("offers" in schema).toBe(false);
    expect("aggregateRating" in schema).toBe(false);
  });

  it("gives every non-NOVA product Product markup on its own URL", () => {
    for (const product of products.filter((p) => p.slug !== "nova")) {
      const schema = productSchema(product);
      expect(schema["@type"]).toBe("Product");
      expect(schema.url).toBe(`${siteUrl}/products/${product.slug}`);
      expect(schema.brand).toEqual({ "@type": "Brand", name: "OMNIEL AI" });
      expect("offers" in schema).toBe(false);
    }
  });

  it("covers every product in the catalogue with unique ids and URLs", () => {
    const schemas = Object.values(productSchemas);
    expect(schemas).toHaveLength(products.length);
    expect(new Set(schemas.map((s) => s["@id"])).size).toBe(products.length);
    expect(new Set(schemas.map((s) => s.url)).size).toBe(products.length);
  });
});
