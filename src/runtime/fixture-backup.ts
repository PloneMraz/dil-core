/**
 * A backup place for fixtures and tests: a directory beside the fixture's
 * store, under the same root, so that removing the root removes both. A host
 * that keeps a store keeps its backup somewhere the store's fate does not
 * reach (`dirBackupPlace` on another volume, or a place of the deployment's).
 */

import * as path from "node:path";
import { dirBackupPlace, type BackupPlace } from "./backup.js";

export function fixtureBackup(root: string): BackupPlace {
  return dirBackupPlace(path.join(root, "backup"));
}
