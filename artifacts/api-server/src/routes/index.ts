import { Router, type IRouter } from "express";
import healthRouter from "./health";
import vaultsRouter from "./vaults";

const router: IRouter = Router();

router.use(healthRouter);
router.use(vaultsRouter);

export default router;
