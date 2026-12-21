export async function mountButtons(root) {
  const artBounds = {
    close: [160, 160, 192, 192],
    menu: [116, 156, 278, 198], shop: [90, 145, 475, 345],
    auto: [69, 69, 118, 118], back: [70, 91, 118, 82], turbo: [54, 64, 136, 125],
    spin: [112, 108, 288, 296], stop: [147, 147, 218, 218],
  };
  // Trace the supplied plates in a common viewBox to keep the rim crisp at HUD size.
  const quick = 'M36 239L119 103Q126 89 141 91L405 118Q418 119 422 133L472 268Q476 277 470 288L392 410Q386 421 373 420L111 393Q97 392 93 381L37 262Q32 250 36 239Z';
  const outlines = {
    auto: quick, turbo: quick,
    back: 'M57 240L191 58Q199 45 216 49L431 115Q445 119 445 135V377Q445 392 431 396L216 463Q200 468 191 454L57 272Q46 256 57 240Z',
    menu: 'M36 130L69 85Q75 76 87 75L379 58Q392 57 402 63L448 89Q458 94 459 108L480 371Q481 384 474 393L442 433Q433 444 421 444L123 458Q111 459 102 453L59 428Q49 422 48 411L31 154Q30 141 36 130Z',
    spin: 'M53 108Q54 95 66 89L113 62Q122 57 133 58L425 75Q437 76 444 87L476 132Q483 142 482 154L463 411Q462 422 452 428L409 454Q399 459 388 458L91 444Q78 443 71 433L38 391Q31 382 32 369Z',
  };
  const textures = new Map();
  function texture(name) {
    if (!textures.has(name)) {
      const image = new Image();
      image.src = `./assets/interface/buttons/${name}.png`;
      textures.set(name, image.decode().then(() => image));
    }
    return textures.get(name);
  }
  // Icons are reused by the menu and the shop. Keep their URLs valid for
  // clones throughout this document's lifetime.
  const iconSources = new Map();
  async function mountKey(button) {
    const kind = button.dataset.keyArt;
    const name = kind;
    const image = await texture(name);
    const size = image.naturalWidth;
    const layer = className => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.className = className;
      canvas.setAttribute('aria-hidden', 'true');
      return canvas;
    };
    const plate = layer('rf-key-plate');
    const ctx = plate.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const ink = document.createElement('span');
    ink.className = 'rf-key-ink';
    ink.setAttribute('aria-hidden', 'true');
    function extract(asset, className, width = size) {
      const [x, y, w, h] = artBounds[asset];
      const pixels = ctx.getImageData(x, y, w, h);
      const rgba = pixels.data;
      for (let i = 0; i < rgba.length; i += 4) {
        const coverage = Math.max(0, (rgba[i + 3] - 179) / 76);
        if (coverage > 0 && coverage < 1) {
          for (let channel = 0; channel < 3; channel++) {
            const base = [16, 17, 20][channel];
            rgba[i + channel] = base + (rgba[i + channel] - base) * rgba[i + 3] / (255 * coverage);
          }
        }
        rgba[i + 3] = 255 * coverage;
      }
      const glyph = layer(className);
      if (width !== size) glyph.width = glyph.height = width;
      glyph.getContext('2d').putImageData(pixels, x, y);
      return glyph;
    }
    const glyph = extract(name, 'rf-key-' + name);
    ink.append(glyph);
    if (kind === 'spin' || kind === 'shop') {
      const extra = kind === 'spin' ? 'stop' : 'close';
      const extraImage = await texture(extra);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(extraImage, 0, 0);
      ink.append(extract(extra, 'rf-key-' + extra, extraImage.naturalWidth));
    }
    // Images use the browser's filtered scaling when the HUD shrinks.
    for (const canvas of [...ink.children]) {
      const img = new Image();
      img.alt = '';
      if (!iconSources.has(canvas.className)) {
        iconSources.set(canvas.className, new Promise((resolve,reject) => {
          canvas.toBlob(blob => blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('Button texture unavailable')));
        }));
      }
      img.src = await iconSources.get(canvas.className);
      await img.decode();
      img.className = canvas.className;
      canvas.replaceWith(img);
      if (kind === 'menu') {
        for (const part of ['top', 'bottom']) {
          const line = img.cloneNode();
          line.className = 'rf-key-' + part;
          ink.append(line);
        }
      }
    }
    const frame = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    frame.setAttribute('viewBox', '0 0 512 512');
    frame.setAttribute('class', 'rf-key-plate');
    frame.setAttribute('aria-hidden', 'true');
    const outline = document.createElementNS(frame.namespaceURI, 'path');
    const plateKind = { shop: 'menu', close: 'spin' }[kind] ?? kind;
    outline.setAttribute('d', outlines[plateKind]);
    outline.setAttribute('vector-effect', 'non-scaling-stroke');
    frame.append(outline);
    button.prepend(frame, ink);
  }
  for (const key of root.querySelectorAll('[data-key-art]')) {
    await mountKey(key).catch(error => {
      const image = new Image();
      image.className = 'rf-key-plate';
      image.alt = '';
      const name = key.dataset.keyArt;
      image.src = `./assets/interface/buttons/${name}.png`;
      key.prepend(image);
      console.warn('Button animation unavailable', error);
    });
  }
}
export function animateShop(shopButton,shop) { const motion=matchMedia('(prefers-reduced-motion: no-preference)'); const animateHud=()=>motion.matches;
  function setupShopMark() {
    const eyes = document.createElement('span');
    eyes.className = 'rf-hud-shop-eyes';
    eyes.setAttribute('aria-hidden', 'true');
    shopButton.append(eyes);
    const sheet = new Image();
    const loopStart = 22, loopEnd = 58, closeStart = 68, lastFrame = 83, frameTime = 1000 / 30;
    let frame = 0, request = 0, time, active = false, ready = false;
    function paint() {
      eyes.style.backgroundPosition = `${frame % 12 * 100 / 11}% ${Math.floor(frame / 12) * 100 / 6}%`;
    }
    function reset() {
      cancelAnimationFrame(request);
      frame = request = 0;
      time = undefined;
      active = false;
      paint();
    }
    function draw(now) {
      time ??= now;
      const steps = Math.min(3, Math.floor((now - time) / frameTime));
      if (steps) {
        time += steps * frameTime;
        if (active) {
          frame += steps;
          if (frame >= loopEnd) frame = loopStart + (frame - loopEnd) % (loopEnd - loopStart);
        } else {
          frame += frame < loopStart ? -steps : steps;
          if (frame <= 0 || frame >= lastFrame) return reset();
        }
        paint();
      }
      request = requestAnimationFrame(draw);
    }
    function sync() {
      if (!ready || !animateHud() || shop.open || shopButton.disabled) return reset();
      const hovered = shopButton.matches(':focus-visible') ||
        (matchMedia('(any-hover: hover)').matches && shopButton.matches(':hover'));
      if (active === hovered) return;
      active = hovered;
      if (active && frame >= closeStart) frame = Math.min(loopStart, (lastFrame - frame) * 2);
      if (!active && frame >= loopStart) frame = closeStart;
      paint();
      if (!request) request = requestAnimationFrame(draw);
    }
    for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) shopButton.addEventListener(event, sync);
    shop.addEventListener('close', sync);
    motion.addEventListener('change', sync);
    function syncSheet() {
      if (!animateHud()) {
        delete shopButton.dataset.shopEyesReady;
        reset();
        return;
      }
      if (!sheet.src) sheet.src = './assets/interface/dopamine-brain-eyes.webp';
      sheet.decode().then(() => {
        if (!animateHud()) return;
        ready = true;
        shopButton.dataset.shopEyesReady = '';
        sync();
      }, () => {});
    }
    motion.addEventListener('change', syncSheet);
    syncSheet();
    return sync;
  }
setupShopMark();}
