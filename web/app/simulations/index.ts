// The Simulations a Lesson can show, by the name its MDX uses. See docs/authoring.md.
import type { Locale } from "@lgbg/content";
import type { ComponentType } from "react";
import { BlendingSimulation } from "./blending";
import { CameraSimulation } from "./camera";
import { CommandBufferSimulation } from "./command-buffer";
import { ComputeSimulation } from "./compute";
import { DiffuseSimulation } from "./diffuse";
import { DepthSimulation } from "./depth";
import { DescriptorSimulation } from "./descriptor";
import { DeviceSimulation } from "./device";
import { FireSimulation } from "./fire";
import { FramesInFlightSimulation } from "./frames-in-flight";
import { ImageLayoutSimulation } from "./image-layout";
import { ImageMemorySimulation } from "./image-memory";
import { InstancingSimulation } from "./instancing";
import { MatrixSimulation } from "./matrix";
import { MipmapSimulation } from "./mipmap";
import { ModelMeshSimulation } from "./model-mesh";
import { ParticleSimulation } from "./particle";
import { PipelineSimulation } from "./pipeline";
import { PipelineStateSimulation } from "./pipeline-state";
import { PresentModeSimulation } from "./present-mode";
import { ShaderSimulation } from "./shader";
import { ShadowMapSimulation } from "./shadow-map";
import { SmokeSimulation } from "./smoke";
import { SoftShadowSimulation } from "./soft-shadow";
import { SpecularSimulation } from "./specular";
import { SrgbSimulation } from "./srgb";
import { StagingSimulation } from "./staging";
import { SwapchainSimulation } from "./swapchain";
import { VertexBufferSimulation } from "./vertex-buffer";

export const SIMULATIONS: Record<string, ComponentType<{ locale: Locale }>> = {
  BlendingSimulation, CameraSimulation, CommandBufferSimulation, ComputeSimulation, DiffuseSimulation, DepthSimulation, DescriptorSimulation, DeviceSimulation, FireSimulation, FramesInFlightSimulation, ImageLayoutSimulation,
  ImageMemorySimulation, InstancingSimulation, MatrixSimulation, MipmapSimulation, ModelMeshSimulation, ParticleSimulation, PipelineSimulation, PipelineStateSimulation, PresentModeSimulation, ShaderSimulation, ShadowMapSimulation, SmokeSimulation, SoftShadowSimulation, SpecularSimulation, SrgbSimulation, StagingSimulation, SwapchainSimulation,
  VertexBufferSimulation,
};
