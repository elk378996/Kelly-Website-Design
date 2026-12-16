import { writeFileSync } from "node:fs";
import { appIcon } from "../src/lib/png";

writeFileSync("public/icon-192.png", appIcon(192));
writeFileSync("public/icon-512.png", appIcon(512));
writeFileSync("public/apple-touch-icon.png", appIcon(180));
