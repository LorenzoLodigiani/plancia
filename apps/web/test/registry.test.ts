import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, parseSchema, pruner, type Index } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import { beforeAll, describe, expect, it } from "vitest";
import { filterRegistry, filterValues, registriesOf, registryColumns, registryFilters, registryItems, registryLinks, registrySlug } from "@/lib/registry";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
let index: Index;
beforeAll(async () => {
  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  index = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

const registry = (slug: string) => {
  const r = registriesOf(index.views).find((x) => x.slug === slug)!;
  return { view: r.view, items: registryItems(r.view, index.items) };
};

describe("registries", () => {
  it("makes one page per registry view, with an address from the name", () => {
    expect(registriesOf(index.views).map((r) => r.slug)).toEqual(["contacts", "customers", "sources"]);
    expect(registrySlug("Société & Bodies")).toBe("societe-bodies");
  });

  it("shows the view's fields, or the first filled ones without repeating the name", () => {
    const customers = registry("customers");
    expect(registryColumns(customers.view, customers.items)).toEqual(["sector", "contact_person", "via", "next_step"]);
    const contacts = registry("contacts");
    expect(registryColumns({ ...contacts.view, fields: undefined }, contacts.items)).toEqual(["role_and_organization", "category", "next_step"]);
  });

  it("filters by the declared fields, counting values, and splits cells with several values", () => {
    const contacts = registry("contacts");
    const [category, stage] = registryFilters(contacts.view, contacts.items);
    expect(category).toEqual({ field: "category", values: [{ value: "customer", name: "customer", count: 2 }, { value: "collaborator", name: "collaborator", count: 1 }, { value: "partner", name: "partner", count: 1 }] });
    // Giulia's stage is in the sponsors row: it counts all the same.
    expect(stage!.values).toEqual([{ value: "contact", name: "contact", count: 1 }]);
    const fake = { ...contacts.items[0]!, fields: { category: "advisor, industry expert" } };
    expect(filterValues(fake, "category")).toEqual(["advisor", "industry expert"]);
  });

  it("searches title, fields and the rows of the other files, ignoring accents and case", () => {
    const { items } = registry("contacts");
    expect(filterRegistry(items, "SPONSORSHIP", {}).map((o) => o.title)).toEqual(["Giulia Bianchi (Fast Pedals)"]);
    expect(filterRegistry(items, "central cafe", {}).map((o) => o.title)).toEqual(["Paolo Neri"]);
    expect(filterRegistry(items, null, { category: "customer" })).toHaveLength(2);
  });

  it("separates the links with the other registries from the rest", () => {
    const keys = new Set(index.items.filter((o) => o.type === "contact" || o.type === "customer").map((o) => o.key));
    const c = registryLinks(["contact:paolo-neri"], index.relations, keys).get("contact:paolo-neri")!;
    expect(c.registries).toEqual(expect.arrayContaining(["customer:central-cafe", "contact:giulia-bianchi-fast-pedals"]));
    expect(c.others).toEqual(expect.arrayContaining([{ type: "document", count: expect.any(Number) }]));
  });
});
