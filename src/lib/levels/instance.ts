import "server-only";
import { createLevelsService } from "./service";
import { prismaLevelsStore } from "./store";

const service = createLevelsService(prismaLevelsStore);

export const getLevels = service.getLevels;
export const updateLevels = service.updateLevels;
export const lastLevelsChange = service.lastChange;
