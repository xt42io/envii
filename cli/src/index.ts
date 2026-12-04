#!/usr/bin/env node
import { createRequire } from "module";
import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { backupCommand } from "./commands/backup.js";
import { restoreCommand } from "./commands/restore.js";
import { listCommand } from "./commands/list.js";

// Read the version from package.json (next to dist/ when installed) so it
// can't drift from the published version.
const require = createRequire(import.meta.url);
const { version } = require("../package.json") as { version: string };

const program = new Command();

program
  .name("envii")
  .description(
    "Backup and restore .env files across machines with recovery-phrase authentication",
  )
  .version(version);

program
  .command("init")
  .description("Initialize Envii for the current user")
  .option("--dev", "Use local API endpoint (http://localhost:4400)")
  .action(initCommand);

program
  .command("backup")
  .description("Backup all .env files in the current directory tree")
  .option("--dev", "Use local API endpoint (http://localhost:4400)")
  .action(backupCommand);

program
  .command("restore")
  .description("Restore all .env files to their projects")
  .option("--dev", "Use local API endpoint (http://localhost:4400)")
  .option("--force", "Overwrite existing .env files")
  .action(restoreCommand);

program
  .command("list")
  .description("List all backed up projects")
  .option("--dev", "Use local API endpoint (http://localhost:4400)")
  .action(listCommand);

program.parse();
