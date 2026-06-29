"use client";

import * as React from "react";

/**
 * Immersive Three.js journey scene (ported from the design's landing.html):
 * a night old-town street the camera flies through as the section scrolls,
 * with a walking character, a bronze statue, a glowing café, lamp posts and an
 * AR "ghost" that fades in mid-beat. `three` is dynamically imported inside the
 * effect so nothing touches WebGL on the server. Driven by `progressRef`
 * (0→1) which the parent updates on scroll — no React re-renders per frame.
 */
export function JourneyScene({ progressRef }: { progressRef: React.RefObject<number> }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};

    import("three")
      .then((THREE) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;

        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        const scene = new THREE.Scene();
        const INK = new THREE.Color("#0a0b14");
        scene.fog = new THREE.FogExp2(INK, 0.018);
        const cam = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

        const resize = () => {
          const w = canvas.clientWidth;
          const h = canvas.clientHeight;
          renderer.setSize(w, h, false);
          cam.aspect = w / h || 1;
          cam.updateProjectionMatrix();
        };

        // ground + wet cobble shimmer
        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 400),
          new THREE.MeshStandardMaterial({ color: "#0c0e1a", roughness: 0.95, metalness: 0 }),
        );
        ground.rotation.x = -Math.PI / 2;
        scene.add(ground);
        const cobble = new THREE.Mesh(
          new THREE.PlaneGeometry(7, 400),
          new THREE.MeshStandardMaterial({ color: "#13162a", roughness: 0.4, metalness: 0.3 }),
        );
        cobble.rotation.x = -Math.PI / 2;
        cobble.position.y = 0.01;
        scene.add(cobble);

        // night façades — old-town blocks with shopfronts, framed windows, cornices
        const plaster = () => {
          const warm = Math.random() < 0.62;
          return new THREE.MeshStandardMaterial({
            color: new THREE.Color().setHSL(warm ? 0.06 + Math.random() * 0.05 : 0.6, warm ? 0.26 : 0.1, 0.1 + Math.random() * 0.06),
            roughness: 0.94,
          });
        };
        const frameMat = new THREE.MeshStandardMaterial({ color: "#0c0d18", roughness: 0.8 });
        const cornMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.07, 0.14, 0.13), roughness: 0.9 });
        const winWarm = new THREE.MeshStandardMaterial({ color: "#3a2a12", emissive: new THREE.Color("#ffbe6a"), emissiveIntensity: 1.6, roughness: 0.4 });
        const winCool = new THREE.MeshStandardMaterial({ color: "#16203a", emissive: new THREE.Color("#a8d4ff"), emissiveIntensity: 1.25, roughness: 0.4 });
        const winOff = new THREE.MeshStandardMaterial({ color: "#10121f", roughness: 0.55, metalness: 0.25 });
        const winGeo = new THREE.PlaneGeometry(0.62, 0.92);
        const frameGeo = new THREE.BoxGeometry(0.16, 1.18, 0.82);
        let bx = 2;
        while (bx > -124) {
          const bw = 5 + Math.random() * 3;
          const thick = 6;
          for (const side of [-1, 1]) {
            const hgt = 7 + Math.random() * 9;
            const cz = bx - bw / 2;
            const wallX = side * (7.6 - thick / 2);
            const b = new THREE.Mesh(new THREE.BoxGeometry(thick, hgt, bw - 0.3), plaster());
            b.position.set(side * 7.6, hgt / 2, cz);
            scene.add(b);
            const corn = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.3, 0.4, bw + 0.15), cornMat);
            corn.position.set(side * 7.6, hgt - 0.22, cz);
            scene.add(corn);
            const roof = new THREE.Mesh(new THREE.BoxGeometry(thick - 0.7, 0.55, bw - 0.8), frameMat);
            roof.position.set(side * 7.6, hgt + 0.28, cz);
            scene.add(roof);
            const shopFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.0, bw - 0.6), frameMat);
            shopFrame.position.set(wallX, 1.0, cz);
            scene.add(shopFrame);
            const shop = new THREE.Mesh(new THREE.PlaneGeometry(bw - 1.1, 1.6), winOff);
            shop.position.set(wallX - side * 0.16, 1.0, cz);
            shop.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
            scene.add(shop);
            const cols = Math.max(2, Math.min(3, Math.round((bw - 1) / 1.7)));
            const rows = Math.min(3, Math.max(1, Math.floor((hgt - 3) / 2.0)));
            for (let r = 0; r < rows; r++)
              for (let c = 0; c < cols; c++) {
                const wz = cz - (bw - 1.6) / 2 + (cols > 1 ? c * ((bw - 1.6) / (cols - 1)) : 0);
                const wy = 2.9 + r * 1.95;
                if (wy > hgt - 0.7) continue;
                const fr = new THREE.Mesh(frameGeo, frameMat);
                fr.position.set(wallX, wy, wz);
                scene.add(fr);
                const k = Math.random();
                const pane = new THREE.Mesh(winGeo, k < 0.6 ? winWarm : k < 0.82 ? winCool : winOff);
                pane.position.set(wallX - side * 0.16, wy, wz);
                pane.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
                scene.add(pane);
              }
          }
          bx -= bw + 0.35;
        }

        // statue — bronze voievod on a stone pedestal ~ z -18
        const stoneMat = new THREE.MeshStandardMaterial({ color: "#3a3b46", roughness: 0.96 });
        const bronze = new THREE.MeshStandardMaterial({ color: "#5c6b54", roughness: 0.5, metalness: 0.55 });
        const statue = new THREE.Group();
        statue.position.set(0, 0, -18);
        const ped0 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 2.6), stoneMat);
        ped0.position.y = 0.2;
        statue.add(ped0);
        const ped1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.4, 2.0), stoneMat);
        ped1.position.y = 0.6;
        statue.add(ped1);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 1.4), stoneMat);
        plinth.position.y = 1.7;
        statue.add(plinth);
        const pedCap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 1.6), stoneMat);
        pedCap.position.y = 2.8;
        statue.add(pedCap);
        const fig = new THREE.Group();
        fig.position.y = 2.9;
        statue.add(fig);
        const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.6, 1.7, 18), bronze);
        robe.position.y = 0.85;
        fig.add(robe);
        const sTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 8, 16), bronze);
        sTorso.position.y = 1.9;
        sTorso.scale.set(1.08, 1, 0.8);
        fig.add(sTorso);
        const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 22), bronze);
        sHead.position.y = 2.52;
        fig.add(sHead);
        const sHat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.22, 16), bronze);
        sHat.position.y = 2.7;
        fig.add(sHat);
        const aLstat = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.72, 6, 12), bronze);
        aLstat.position.set(-0.34, 1.86, 0);
        aLstat.rotation.z = 0.16;
        fig.add(aLstat);
        const aRu = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 6, 12), bronze);
        aRu.position.set(0.34, 2.06, 0.04);
        aRu.rotation.z = -0.95;
        fig.add(aRu);
        const aRf = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 6, 12), bronze);
        aRf.position.set(0.68, 2.34, 0.16);
        aRf.rotation.z = -1.25;
        fig.add(aRf);
        scene.add(statue);

        // café warm window ~ z -52, side
        const cafe = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshBasicMaterial({ color: "#e8973a" }));
        cafe.position.set(-4.9, 2.3, -52);
        cafe.rotation.y = Math.PI / 2;
        scene.add(cafe);
        const cafeGlow = new THREE.PointLight("#E8973A", 0, 16, 2);
        cafeGlow.position.set(-4, 2.6, -52);
        scene.add(cafeGlow);
        // illuminated café sign (canvas texture)
        const signCanvas = document.createElement("canvas");
        signCanvas.width = 640;
        signCanvas.height = 140;
        const sx = signCanvas.getContext("2d");
        let signMat: import("three").MeshBasicMaterial | null = null;
        if (sx) {
          sx.fillStyle = "#0f0a05";
          sx.fillRect(0, 0, 640, 140);
          sx.strokeStyle = "rgba(255,206,143,.55)";
          sx.lineWidth = 4;
          sx.strokeRect(8, 8, 624, 124);
          sx.textAlign = "center";
          sx.textBaseline = "middle";
          sx.font = '600 58px "Hedvig Letters Serif", Georgia, serif';
          sx.shadowColor = "#ffb957";
          sx.shadowBlur = 22;
          sx.fillStyle = "#ffd79a";
          sx.fillText("CĂRTUREȘTI CAFE", 320, 76);
          const signTex = new THREE.CanvasTexture(signCanvas);
          signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, opacity: 0.5 });
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), signMat);
          sign.position.set(-4.45, 4.0, -52);
          sign.rotation.y = Math.PI / 2;
          scene.add(sign);
        }

        // the character — jointed humanoid walking down the street
        const figure = new THREE.Group();
        const skin = new THREE.MeshStandardMaterial({ color: "#c79a68", roughness: 0.66, metalness: 0 });
        const hairM = new THREE.MeshStandardMaterial({ color: "#211810", roughness: 0.85 });
        const coat = new THREE.MeshStandardMaterial({ color: "#26304e", roughness: 0.8 });
        const coatD = new THREE.MeshStandardMaterial({ color: "#1d2542", roughness: 0.85 });
        const legMat = new THREE.MeshStandardMaterial({ color: "#23252f", roughness: 0.85 });
        const shoeMat = new THREE.MeshStandardMaterial({ color: "#14151c", roughness: 0.55 });
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.225, 28, 28), skin);
        head.position.y = 2.02;
        head.scale.set(0.92, 1.08, 0.96);
        figure.add(head);
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.238, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), hairM);
        hair.position.set(0, 2.06, -0.02);
        figure.add(hair);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.18, 14), skin);
        neck.position.y = 1.82;
        figure.add(neck);
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.5, 12, 20), coat);
        body.position.y = 1.5;
        body.scale.set(1.16, 1, 0.72);
        figure.add(body);
        const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.18, 10, 16), coatD);
        waist.position.y = 1.12;
        waist.scale.set(1.08, 1, 0.74);
        figure.add(waist);
        const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.1, 10, 16), legMat);
        hips.position.y = 0.95;
        hips.scale.set(1.14, 1, 0.78);
        figure.add(hips);
        const shoulderGeo = new THREE.SphereGeometry(0.115, 16, 16);
        const shL = new THREE.Mesh(shoulderGeo, coat);
        shL.position.set(-0.3, 1.66, 0);
        figure.add(shL);
        const shR = new THREE.Mesh(shoulderGeo, coat);
        shR.position.set(0.3, 1.66, 0);
        figure.add(shR);
        const armR = new THREE.Group();
        armR.position.set(0.3, 1.66, 0);
        const armRu = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.34, 8, 14), coat);
        armRu.position.set(0.12, -0.05, 0.05);
        armRu.rotation.z = -0.75;
        armR.add(armRu);
        const armRf = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.3, 8, 14), skin);
        armRf.position.set(0.27, 0.14, 0.32);
        armRf.rotation.x = -1.15;
        armR.add(armRf);
        const handR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), skin);
        handR.position.set(0.29, 0.16, 0.5);
        armR.add(handR);
        figure.add(armR);
        const armL = new THREE.Group();
        armL.position.set(-0.3, 1.66, 0);
        const armLu = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.36, 8, 14), coat);
        armLu.position.y = -0.2;
        armL.add(armLu);
        const armLf = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.32, 8, 14), skin);
        armLf.position.y = -0.56;
        armL.add(armLf);
        const handL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), skin);
        handL.position.y = -0.74;
        armL.add(handL);
        figure.add(armL);
        const makeLeg = (x: number) => {
          const g = new THREE.Group();
          g.position.set(x, 0.92, 0);
          const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.4, 8, 14), legMat);
          thigh.position.y = -0.24;
          g.add(thigh);
          const lo = new THREE.Group();
          lo.position.y = -0.5;
          const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.4, 8, 14), legMat);
          calf.position.y = -0.22;
          lo.add(calf);
          const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.3), shoeMat);
          shoe.position.set(0, -0.46, 0.07);
          lo.add(shoe);
          g.add(lo);
          (g as unknown as { _lo: THREE.Group })._lo = lo;
          return g;
        };
        const legL = makeLeg(-0.13);
        const legR = makeLeg(0.13);
        figure.add(legL, legR);
        const legLlo = (legL as unknown as { _lo: THREE.Group })._lo;
        const legRlo = (legR as unknown as { _lo: THREE.Group })._lo;
        const phone = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.56, 0.04), new THREE.MeshStandardMaterial({ color: "#05060c" }));
        const screenM = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.46), new THREE.MeshBasicMaterial({ color: "#D9AC55" }));
        screenM.position.z = 0.025;
        phone.add(screenM);
        phone.position.set(0.5, 1.86, 0.5);
        phone.rotation.set(-0.6, 0, -0.15);
        figure.add(phone);
        const phoneGlow = new THREE.PointLight("#D9AC55", 2.4, 5, 2);
        phoneGlow.position.set(0.5, 1.86, 0.66);
        figure.add(phoneGlow);
        figure.position.set(0.6, 0, 0);
        figure.rotation.y = Math.PI;
        scene.add(figure);

        // AR character — a luminous translucent voievod (hidden until beat 2)
        const ghostMat = new THREE.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        const ghost = new THREE.Group();
        const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 18), ghostMat);
        gHead.position.y = 2.5;
        ghost.add(gHead);
        const gTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 8, 14), ghostMat);
        gTorso.position.y = 1.78;
        gTorso.scale.set(1, 1, 0.72);
        ghost.add(gTorso);
        const gRobe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.6, 18, 1, true), ghostMat);
        gRobe.position.y = 0.85;
        ghost.add(gRobe);
        const gArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.7, 6, 12), ghostMat);
        gArmL.position.set(-0.34, 1.82, 0);
        gArmL.rotation.z = 0.32;
        ghost.add(gArmL);
        const gArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.72, 6, 12), ghostMat);
        gArmR.position.set(0.36, 1.98, 0.12);
        gArmR.rotation.z = -0.7;
        ghost.add(gArmR);
        ghost.position.set(1.7, 0, -17.1);
        ghost.scale.set(1.12, 1.12, 1.12);
        scene.add(ghost);
        const ghostLight = new THREE.PointLight("#9fd8ff", 0, 9, 2);
        ghostLight.position.set(1.7, 2, -17.1);
        scene.add(ghostLight);

        // lighting — night: low moonlight + warm lamp pools + window spill
        scene.add(new THREE.HemisphereLight("#2c3760", "#08090f", 0.7));
        scene.add(new THREE.AmbientLight("#171f3a", 0.35));
        const moon = new THREE.DirectionalLight("#b3c0e2", 0.6);
        moon.position.set(-8, 16, 6);
        scene.add(moon);
        const fillLight = new THREE.DirectionalLight("#5a6fb0", 0.28);
        fillLight.position.set(10, 8, -20);
        scene.add(fillLight);
        const poleMat = new THREE.MeshStandardMaterial({ color: "#15171f", roughness: 0.55, metalness: 0.45 });
        const lampGlass = new THREE.MeshStandardMaterial({ color: "#3a2c10", emissive: new THREE.Color("#ffce8f"), emissiveIntensity: 2.4, roughness: 0.4 });
        const makeLamp = (x: number, z: number) => {
          const g = new THREE.Group();
          g.position.set(x, 0, z);
          const inward = -Math.sign(x);
          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 12), poleMat);
          base.position.y = 0.25;
          g.add(base);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.6, 12), poleMat);
          pole.position.y = 2.55;
          g.add(pole);
          const hx = inward * 0.8;
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), poleMat);
          arm.position.set(hx * 0.5, 4.7, 0);
          arm.rotation.z = Math.PI / 2;
          g.add(arm);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.17, 0.32, 8), poleMat);
          cap.position.set(hx, 4.78, 0);
          g.add(cap);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), lampGlass);
          bulb.position.set(hx, 4.5, 0);
          g.add(bulb);
          const lp = new THREE.PointLight("#ffc078", 6.5, 17, 2);
          lp.position.set(hx, 4.4, 0);
          g.add(lp);
          scene.add(g);
        };
        for (let z = 2; z > -118; z -= 16) {
          makeLamp(-5.7, z);
          makeLamp(5.7, z - 8);
        }
        for (let z = 0; z > -114; z -= 12) {
          const cl = new THREE.PointLight("#ffd9a0", 3.6, 15, 2);
          cl.position.set(0, 4.4, z);
          scene.add(cl);
        }
        const gateGlow = new THREE.PointLight("#D9AC55", 10, 20, 2);
        gateGlow.position.set(0, 5, -18);
        scene.add(gateGlow);
        const gateGlow2 = new THREE.PointLight("#D9AC55", 5, 15, 2);
        gateGlow2.position.set(0, 2, -30);
        scene.add(gateGlow2);
        const charKey = new THREE.PointLight("#cfd6ee", 3.2, 10, 2);
        charKey.position.set(0.6, 3, 4);
        scene.add(charKey);

        // camera keyframes per beat (pos + look target)
        const KF = [
          { p: [2.2, 2.2, 6], t: [0.4, 1.7, -2] },
          { p: [1.6, 2.0, -9], t: [0.8, 2.4, -18] },
          { p: [-2.4, 1.9, -44], t: [-4.4, 2.2, -52] },
          { p: [0.4, 2.3, -60], t: [0, 2.6, -78] },
          { p: [0.2, 3.4, -86], t: [0, 1.4, -104] },
        ];
        const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
        const setCam = (prog: number) => {
          const seg = prog * (KF.length - 1);
          let i = Math.floor(seg);
          if (i >= KF.length - 1) i = KF.length - 2;
          const f = seg - i;
          const A = KF[i];
          const B = KF[i + 1];
          cam.position.set(lerp(A.p[0], B.p[0], f), lerp(A.p[1], B.p[1], f), lerp(A.p[2], B.p[2], f));
          cam.lookAt(lerp(A.t[0], B.t[0], f), lerp(A.t[1], B.t[1], f), lerp(A.t[2], B.t[2], f));
          figure.position.z = lerp(0, -100, prog);
          figure.position.x = 0.6 + Math.sin(prog * 8) * 0.05;
          figure.rotation.y = Math.PI;
          const wk = prog * 46;
          legL.rotation.x = Math.sin(wk) * 0.5;
          legLlo.rotation.x = Math.max(0, -Math.cos(wk)) * 0.7;
          legR.rotation.x = Math.sin(wk + Math.PI) * 0.5;
          legRlo.rotation.x = Math.max(0, -Math.cos(wk + Math.PI)) * 0.7;
          armL.rotation.x = Math.sin(wk + Math.PI) * 0.5;
          body.position.y = 1.5 + Math.abs(Math.sin(wk)) * 0.02;
          head.position.y = 2.02 + Math.abs(Math.sin(wk)) * 0.02;
          charKey.position.set(figure.position.x + 0.6, 3.2, figure.position.z + 3.5);
          const gv = Math.max(0, Math.min(1, (prog - 0.18) / 0.14)) * Math.max(0, Math.min(1, 1 - (prog - 0.42) / 0.1));
          ghostMat.opacity = gv * 0.85;
          ghostLight.intensity = gv * 5;
          ghost.position.y = Math.sin(performance.now() * 0.001) * 0.1;
          const cv = Math.max(0, Math.min(1, 1 - Math.abs(prog - 0.5) / 0.12));
          cafeGlow.intensity = cv * 9;
          if (signMat) signMat.opacity = 0.5 + cv * 0.5;
        };

        resize();
        setCam(0);
        let raf = 0;
        const renderLoop = () => {
          setCam(progressRef.current ?? 0);
          renderer.render(scene, cam);
          raf = requestAnimationFrame(renderLoop);
        };
        raf = requestAnimationFrame(renderLoop);
        window.addEventListener("resize", resize);

        cleanup = () => {
          cancelAnimationFrame(raf);
          window.removeEventListener("resize", resize);
          renderer.dispose();
        };
      })
      .catch(() => {
        /* WebGL/module unavailable → the static fallback in the section remains */
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [progressRef]);

  return <canvas ref={canvasRef} className="journey-canvas" aria-hidden />;
}
