import { composeTokenLayers } from "./layers";
import { compareTokenPaths } from "./paths";
import { isTokenReference } from "./references";
import { createTokenTrace } from "./provenance";
import { deepFreeze, snapshotLayers } from "./snapshot";
import { shadowColorReferences, validateTokenLayers } from "./validation";
import type {
  ResolvedToken,
  ShadowLayerValue,
  TokenIssue,
  TokenLayer,
  TokenResolutionResult,
  TokenSource,
  TokenTrace,
  TokenValueMap,
} from "./types";

interface ValueResolution {
  readonly value: TokenValueMap[keyof TokenValueMap];
  readonly referenceChain: readonly string[];
  readonly valueSource: TokenSource;
  readonly colorReferences?: readonly string[];
}

function emptyResult(issues: readonly TokenIssue[]): TokenResolutionResult {
  return deepFreeze({
    isValid: false,
    tokens: {},
    traces: {},
    issues: [...issues],
  });
}

/**
 * Resolves a complete stack atomically. Invalid stacks produce no resolved
 * values; the engine never substitutes a fallback for an invalid definition.
 *
 * Accepts unknown input (for example parsed JSON) and reports malformed data as
 * issues instead of throwing. The result is a detached, deeply frozen snapshot:
 * editing the input afterwards never changes returned values, definitions,
 * traces, or CSS generated from them, and caller-owned objects are not frozen.
 */
export function resolveTokens(layers: unknown): TokenResolutionResult {
  const validationIssues = validateTokenLayers(layers);
  if (validationIssues.length > 0) return emptyResult(validationIssues);

  // validateTokenLayers accepted the input, so it is a well-formed layer stack.
  const composition = composeTokenLayers(snapshotLayers(layers as readonly TokenLayer[]));
  if (composition.issues.length > 0) return emptyResult(composition.issues);

  const memo = new Map<string, ValueResolution>();
  const defensiveIssues: TokenIssue[] = [];

  const resolveValue = (path: string, stack: readonly string[] = []): ValueResolution | undefined => {
    const cached = memo.get(path);
    if (cached) return cached;

    if (stack.includes(path)) {
      const cycle = [...stack, path];
      defensiveIssues.push({
        code: "REFERENCE_CYCLE",
        affectedToken: path,
        explanation: `Token reference cycle detected: ${cycle.join(" -> ")}.`,
        referenceChain: cycle,
      });
      return undefined;
    }

    const composed = composition.tokens.get(path);
    if (!composed) return undefined;

    const rawValue = composed.definition.value;
    if (isTokenReference(rawValue)) {
      const target = resolveValue(rawValue.$ref, [...stack, path]);
      if (!target) {
        defensiveIssues.push({
          code: "UNKNOWN_REFERENCE",
          affectedToken: path,
          sourceLayer: composed.sourceLayer.id,
          sourceLayerType: composed.sourceLayer.type,
          explanation: `Token "${path}" could not resolve reference "${rawValue.$ref}".`,
          referenceChain: [...stack, path, rawValue.$ref],
        });
        return undefined;
      }

      const resolved: ValueResolution = {
        value: target.value,
        referenceChain: [path, ...target.referenceChain],
        valueSource: target.valueSource,
        ...(target.colorReferences ? { colorReferences: target.colorReferences } : {}),
      };
      memo.set(path, resolved);
      return resolved;
    }

    // Structured shadow: geometry is literal here; each layer colour may be a reference to a colour token.
    const colorPaths = composed.definition.type === "shadow" ? shadowColorReferences(rawValue) : [];
    if (colorPaths.length > 0) {
      const layers: ShadowLayerValue[] = [];
      for (const layer of rawValue as readonly ShadowLayerValue[]) {
        if (typeof layer.color === "string") {
          layers.push(layer);
          continue;
        }
        const colorPath = layer.color.$ref;
        const target = resolveValue(colorPath, [...stack, path]);
        if (!target || typeof target.value !== "string") {
          defensiveIssues.push({
            code: "UNKNOWN_REFERENCE",
            affectedToken: path,
            sourceLayer: composed.sourceLayer.id,
            sourceLayerType: composed.sourceLayer.type,
            explanation: `Shadow token "${path}" could not resolve color reference "${colorPath}".`,
            referenceChain: [...stack, path, colorPath],
          });
          return undefined;
        }
        layers.push({ ...layer, color: target.value });
      }
      const resolved: ValueResolution = {
        value: layers,
        referenceChain: [path],
        valueSource: composed.sourceLayer,
        colorReferences: colorPaths,
      };
      memo.set(path, resolved);
      return resolved;
    }

    const resolved: ValueResolution = {
      value: rawValue,
      referenceChain: [path],
      valueSource: composed.sourceLayer,
    };
    memo.set(path, resolved);
    return resolved;
  };

  const tokens: Record<string, ResolvedToken> = {};
  const traces: Record<string, TokenTrace> = {};
  const paths = [...composition.tokens.keys()].sort(compareTokenPaths);

  for (const path of paths) {
    const composed = composition.tokens.get(path);
    const resolvedValue = resolveValue(path);
    if (!composed || !resolvedValue) continue;

    const token: ResolvedToken = {
      path,
      type: composed.definition.type,
      value: resolvedValue.value,
      originalDefinition: composed.originalDefinition,
      originalSourceLayer: composed.originalSourceLayer,
      definition: composed.definition,
      sourceLayer: composed.sourceLayer,
      valueSource: resolvedValue.valueSource,
      overrideHistory: composed.overrideHistory,
      referenceChain: resolvedValue.referenceChain,
      ...(resolvedValue.colorReferences ? { colorReferences: resolvedValue.colorReferences } : {}),
    };

    tokens[path] = token;
    traces[path] = createTokenTrace(token);
  }

  if (defensiveIssues.length > 0) return emptyResult(defensiveIssues);

  return deepFreeze({
    isValid: true,
    tokens,
    traces,
    issues: [],
  });
}
