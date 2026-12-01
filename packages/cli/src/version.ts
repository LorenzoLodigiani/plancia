import pkg from "../package.json" with { type: "json" };

/** The version of `plancia-cli` this build is: the hook files ask npm for exactly this one. */
export const VERSION: string = pkg.version;
