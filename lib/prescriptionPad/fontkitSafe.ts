import fontkit from "@pdf-lib/fontkit";

/**
 * @pdf-lib/fontkit drops letters when it embeds a small subset of some fonts (Carlito among them):
 * it stores glyph offsets halved, which is only valid when every glyph has an even length.
 * Asking for full-size ("long") offsets avoids that. The fonts themselves are not changed.
 */
type Loca = { offsets: number[]; version?: number };
type Subset = { loca?: Loca };
type Kit = { create: (data: Uint8Array, name?: string) => { createSubset: () => Subset } };

const safe: Kit = {
  create(data, name) {
    const font = (fontkit as unknown as Kit).create(data, name);
    const original = font.createSubset.bind(font);
    font.createSubset = () => {
      const subset = original();
      let loca: Loca | undefined;
      Object.defineProperty(subset, "loca", {
        configurable: true, enumerable: true,
        get: () => loca,
        set: (v: Loca) => { v.version = 1; loca = v; },
      });
      return subset;
    };
    return font;
  },
};

export default safe as unknown as typeof fontkit;
