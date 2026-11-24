import {
  autoUpdate as engineAutoUpdate,
  computePosition as engineCompute,
} from "../../dist/position/index.js";
import {
  autoUpdate as oracleAutoUpdate,
  computePosition as oracleCompute,
  flip as oracleFlip,
  offset as oracleOffset,
  shift as oracleShift,
} from "@floating-ui/dom";

function oracleMiddleware(options) {
  const middleware = [];
  if (options.offset !== undefined) {
    middleware.push(oracleOffset(options.offset));
  }
  if (options.flip !== false) {
    middleware.push(oracleFlip({ padding: options.padding ?? 0 }));
  }
  if (options.shift !== false) {
    middleware.push(oracleShift({ padding: options.padding ?? 0 }));
  }
  return middleware;
}

window.parity = {
  watch(reference, floating, options, onEngine, onOracle) {
    const oracleOptions = {
      placement: options.placement,
      strategy: options.strategy,
      middleware: oracleMiddleware(options),
    };
    const stopEngine = engineAutoUpdate(reference, floating, () => {
      onEngine(engineCompute(reference, floating, options));
    });
    const stopOracle = oracleAutoUpdate(reference, floating, async () => {
      onOracle(await oracleCompute(reference, floating, oracleOptions));
    });
    return () => {
      stopEngine();
      stopOracle();
    };
  },

  async compare(reference, floating, options) {
    const engine = engineCompute(reference, floating, options);
    const oracle = await oracleCompute(reference, floating, {
      placement: options.placement,
      strategy: options.strategy,
      middleware: oracleMiddleware(options),
    });
    return { engine, oracle };
  },
};
