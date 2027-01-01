import { describe, expect, it } from "vitest";
import { light, waterMaterial } from "./shaders";

describe("the lake", () => {
  it("takes its colours from the light, so it is never drawn without them, however late it is made", () => {
    light.uLakeTop.value.set("#123456");
    light.uLakeDeep.value.set("#654321");
    const { uniforms } = waterMaterial();
    expect(uniforms.uLakeTop.value.getHexString()).toBe("123456");
    expect(uniforms.uLakeDeep.value.getHexString()).toBe("654321");
  });
});
