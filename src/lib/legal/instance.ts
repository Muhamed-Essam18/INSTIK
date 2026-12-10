import "server-only";
import { createLegalService } from "./service";
import { prismaLegalStore } from "./store";

const service = createLegalService(prismaLegalStore);

export const getLegalPage = service.getLegalPage;
export const getLegalForEditing = service.getForEditing;
export const saveLegalPage = service.saveLegalPage;
