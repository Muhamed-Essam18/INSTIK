import "server-only";
import { createOrderService } from "./order";
import { prismaOrderStore } from "./order-store";

const service = createOrderService(prismaOrderStore);

export const listLevelVideos = service.list;
export const reorderLevel = service.reorderLevel;
