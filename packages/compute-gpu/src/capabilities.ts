const limitNames = [
  "maxBufferSize", "maxStorageBufferBindingSize", "maxUniformBufferBindingSize",
  "maxStorageBuffersPerShaderStage", "maxUniformBuffersPerShaderStage",
  "minStorageBufferOffsetAlignment", "minUniformBufferOffsetAlignment",
  "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY", "maxComputeWorkgroupSizeZ",
  "maxComputeWorkgroupsPerDimension", "maxComputeInvocationsPerWorkgroup", "maxComputeWorkgroupStorageSize",
  "maxBindGroups", "maxBindingsPerBindGroup", "maxDynamicStorageBuffersPerPipelineLayout",
  "maxDynamicUniformBuffersPerPipelineLayout", "maxTextureDimension1D", "maxTextureDimension2D",
  "maxTextureDimension3D", "maxTextureArrayLayers", "maxSampledTexturesPerShaderStage",
  "maxStorageTexturesPerShaderStage", "maxSamplersPerShaderStage",
] as const satisfies readonly (keyof GPUSupportedLimits)[];

export type GpuLimits = { readonly [Key in (typeof limitNames)[number]]: number | null };
export type GpuCapabilities = {
  readonly limits: GpuLimits;
  readonly features: readonly string[];
  readonly timestampQuery: boolean;
  readonly shaderF16: boolean;
  readonly subgroups: boolean;
};
export type AdapterCapabilities = GpuCapabilities & {
  readonly vendor: string | null;
  readonly architecture: string | null;
  readonly description: string | null;
  readonly fallback: boolean | null;
};

export const probeBudget = Object.freeze({ bufferBytes: 16, totalBytes: 32, workgroupSize: 4, workgroups: 1 });

function boundedLabel(value: string | undefined): string | null {
  return value?.trim().slice(0, 120) || null;
}

export function capabilities(source: Pick<GPUDevice, "limits" | "features">): GpuCapabilities {
  const limits = Object.fromEntries(limitNames.map((name) => {
    const value = source.limits[name];
    return [name, Number.isSafeInteger(value) && value >= 0 ? value : null];
  })) as GpuLimits;
  const features = source.features;
  return { limits, features: [...features].sort(), timestampQuery: features.has("timestamp-query"),
    shaderF16: features.has("shader-f16"), subgroups: features.has("subgroups") };
}

export function adapterCapabilities(adapter: GPUAdapter): AdapterCapabilities {
  const info = adapter.info;
  return {
    ...capabilities(adapter),
    vendor: boundedLabel(info?.vendor),
    architecture: boundedLabel(info?.architecture),
    description: boundedLabel(info?.description),
    fallback: typeof info?.isFallbackAdapter === "boolean" ? info.isFallbackAdapter : null,
  };
}

export function supportsProbe({ limits }: GpuCapabilities): boolean {
  const minimum = {
    maxBufferSize: probeBudget.bufferBytes,
    maxStorageBufferBindingSize: probeBudget.bufferBytes,
    maxStorageBuffersPerShaderStage: 1,
    maxComputeWorkgroupSizeX: probeBudget.workgroupSize,
    maxComputeInvocationsPerWorkgroup: probeBudget.workgroupSize,
    maxComputeWorkgroupsPerDimension: probeBudget.workgroups,
    maxBindGroups: 1,
    maxBindingsPerBindGroup: 1,
  } satisfies Partial<Record<keyof GpuLimits, number>>;
  return Object.entries(minimum).every(([name, required]) => (limits[name as keyof GpuLimits] ?? 0) >= required);
}
