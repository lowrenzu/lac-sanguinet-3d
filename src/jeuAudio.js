// Acoustic DSP Web Audio engine for Sanguinet Drive 3D (0 KB external assets).
// Models 4-stroke combustion via custom PeriodicWave harmonics, dual-formant exhaust
// manifold resonance, firing-pulse brown-noise exhaust rumble, realistic gear shifts
// with sporty lift-off exhaust pops, asphalt tire/wind roll, and DynamicsCompressor bus.

const CAR_AUDIO_PROFILES = {
    sport4: {
        idleHz: 32, redlineHz: 112,
        harmonics: [0, 1.0, 0.56, 0.30, 0.18, 0.08, 0.04],
        subRatio: 0.5, subGain: 0.42,
        boomHz: 112, intakeHz: 310, lpfIdle: 165, lpfMax: 580,
        rumbleGain: 0.24, engineGain: 0.14, drive: 1.9, sportyPops: true,
    },
    v12: {
        idleHz: 38, redlineHz: 144,
        harmonics: [0, 0.85, 0.72, 0.54, 0.28, 0.16, 0.09, 0.04],
        subRatio: 0.5, subGain: 0.32,
        boomHz: 132, intakeHz: 420, lpfIdle: 195, lpfMax: 720,
        rumbleGain: 0.22, engineGain: 0.15, drive: 2.1, sportyPops: true,
    },
    v8: {
        idleHz: 27, redlineHz: 98,
        harmonics: [0, 1.0, 0.68, 0.42, 0.24, 0.12, 0.06],
        subRatio: 0.5, subGain: 0.52,
        boomHz: 92, intakeHz: 265, lpfIdle: 145, lpfMax: 510,
        rumbleGain: 0.30, engineGain: 0.155, drive: 2.35, sportyPops: true,
    },
    vr6: {
        idleHz: 31, redlineHz: 118,
        harmonics: [0, 0.95, 0.62, 0.46, 0.22, 0.12, 0.05],
        subRatio: 0.5, subGain: 0.40,
        boomHz: 108, intakeHz: 340, lpfIdle: 160, lpfMax: 590,
        rumbleGain: 0.25, engineGain: 0.145, drive: 2.05, sportyPops: true,
    },
    diesel: {
        idleHz: 24, redlineHz: 70,
        harmonics: [0, 1.0, 0.44, 0.22, 0.10, 0.04],
        subRatio: 0.5, subGain: 0.48,
        boomHz: 82, intakeHz: 210, lpfIdle: 120, lpfMax: 340,
        rumbleGain: 0.26, engineGain: 0.12, drive: 1.6, sportyPops: false,
    },
    electric: {
        idleHz: 82, redlineHz: 240,
        harmonics: [0, 1.0, 0.12, 0.04],
        subRatio: 0.5, subGain: 0.12,
        boomHz: 160, intakeHz: 320, lpfIdle: 180, lpfMax: 420,
        rumbleGain: 0.03, engineGain: 0.048, drive: 1.0, sportyPops: false,
    },
};

function makeSoftClipCurve(amount = 2.0) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * amount);
    }
    return curve;
}

// Warm organic brown/pink hybrid noise (deep exhaust air + tire roll, peak-normalized to never spike)
function createWarmNoiseBuffer(ctx, durationSec = 2.4, brownMix = 0.55) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, lastBrown = 0;
    let peak = 1e-4;
    for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09;
        b6 = w * 0.115926;
        // Leaky brown integrator (0.96 decay prevents random-walk DC blowups!)
        lastBrown = lastBrown * 0.96 + w * 0.04;
        const v = pink * (1 - brownMix) + lastBrown * 2.2 * brownMix;
        out[i] = v;
        const av = Math.abs(v);
        if (av > peak) peak = av;
    }
    // Normalize strictly to ±0.42 full-scale so no random seed can ever clip or blast
    const norm = 0.42 / peak;
    for (let i = 0; i < len; i++) out[i] *= norm;
    return buf;
}

export function createGameAudio() {
    let ctx = null;
    let compressor = null;
    let masterGain = null;

    // Combustion oscillators (PeriodicWave + sub-octave)
    let oscMain = null;
    let oscSub = null;
    let subGainNode = null;
    let shaper = null;
    let boomFilter = null;
    let intakeFilter = null;
    let engineLPF = null;
    let engineGain = null;

    // Organic brown-noise exhaust rumble layer (pulsed by firing rate)
    let rumbleSrc = null;
    let rumbleBP = null;
    let rumbleGain = null;
    let purrLfo = null;
    let purrDepth = null;

    // Road/tire roll & wind rush
    let roadSrc = null;
    let roadLPF = null;
    let roadGain = null;

    // Drift tire rubber scrub (modulated dual-resonance)
    let driftSrc = null;
    let driftBP1 = null;
    let driftBP2 = null;
    let driftGain = null;

    let enabled = true;
    let unlocked = false;
    let disposed = false;
    let lastAudioType = '';
    let smoothedRpm = 0;
    let smoothedThrottle = 0;
    let currentGear = 1;
    let shiftDip = 0;
    let prevThrottle = 0;
    let popCooldown = 0;

    const periodicWaves = new Map();
    function getWave(audioType, harmonics) {
        if (!periodicWaves.has(audioType)) {
            const real = new Float32Array(harmonics.length);
            const imag = new Float32Array(harmonics);
            periodicWaves.set(audioType, ctx.createPeriodicWave(real, imag, { disableNormalization: false }));
        }
        return periodicWaves.get(audioType);
    }

    function ensureInit() {
        if (disposed || ctx) return !!ctx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        try {
            ctx = new AC();

            // Brickwall-safe master dynamics compressor so audio stays warm and can NEVER blast or clip
            compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -18;
            compressor.knee.value = 14;
            compressor.ratio.value = 10;
            compressor.attack.value = 0.002;
            compressor.release.value = 0.12;

            masterGain = ctx.createGain();
            // Always boot silent (0.0) and fade in smoothly after AudioContext is running to prevent startup pops
            masterGain.gain.setValueAtTime(0.0, ctx.currentTime);
            masterGain.connect(compressor);
            compressor.connect(ctx.destination);

            // Exhaust manifold saturation + dual-formant EQ + warm lowpass
            shaper = ctx.createWaveShaper();
            shaper.curve = makeSoftClipCurve(2.0);
            shaper.oversample = '2x';

            boomFilter = ctx.createBiquadFilter();
            boomFilter.type = 'peaking';
            boomFilter.frequency.value = 110;
            boomFilter.Q.value = 1.6;
            boomFilter.gain.value = 6.5;

            intakeFilter = ctx.createBiquadFilter();
            intakeFilter.type = 'peaking';
            intakeFilter.frequency.value = 310;
            intakeFilter.Q.value = 1.4;
            intakeFilter.gain.value = 3.5;

            engineLPF = ctx.createBiquadFilter();
            engineLPF.type = 'lowpass';
            engineLPF.frequency.value = 180;
            engineLPF.Q.value = 0.95;

            engineGain = ctx.createGain();
            engineGain.gain.value = 0.0;

            shaper.connect(boomFilter);
            boomFilter.connect(intakeFilter);
            intakeFilter.connect(engineLPF);
            engineLPF.connect(engineGain);
            engineGain.connect(masterGain);

            oscMain = ctx.createOscillator();
            oscMain.frequency.value = 32;
            oscMain.setPeriodicWave(getWave('sport4', CAR_AUDIO_PROFILES.sport4.harmonics));
            lastAudioType = 'sport4';

            oscSub = ctx.createOscillator();
            oscSub.type = 'sine';
            oscSub.frequency.value = 17;

            subGainNode = ctx.createGain();
            subGainNode.gain.value = 0.42;

            oscMain.connect(shaper);
            oscSub.connect(subGainNode);
            subGainNode.connect(shaper);

            // Exhaust air rumble (brown noise through resonant exhaust bandpass)
            const brownBuf = createWarmNoiseBuffer(ctx, 2.4, 0.72);
            const pinkBuf = createWarmNoiseBuffer(ctx, 2.2, 0.25);

            rumbleSrc = ctx.createBufferSource();
            rumbleSrc.buffer = brownBuf;
            rumbleSrc.loop = true;

            rumbleBP = ctx.createBiquadFilter();
            rumbleBP.type = 'bandpass';
            rumbleBP.frequency.value = 125;
            rumbleBP.Q.value = 1.1;

            rumbleGain = ctx.createGain();
            rumbleGain.gain.value = 0.0;

            rumbleSrc.connect(rumbleBP);
            rumbleBP.connect(rumbleGain);
            rumbleGain.connect(shaper);

            // Cylinder firing pulse LFO modulating filter warmth
            purrLfo = ctx.createOscillator();
            purrLfo.type = 'sine';
            purrLfo.frequency.value = 13;
            purrDepth = ctx.createGain();
            purrDepth.gain.value = 28;
            purrLfo.connect(purrDepth);
            purrDepth.connect(engineLPF.frequency);

            // Road / tire roll + soft wind rush
            roadSrc = ctx.createBufferSource();
            roadSrc.buffer = pinkBuf;
            roadSrc.loop = true;
            roadLPF = ctx.createBiquadFilter();
            roadLPF.type = 'lowpass';
            roadLPF.frequency.value = 220;
            roadLPF.Q.value = 0.6;
            roadGain = ctx.createGain();
            roadGain.gain.value = 0.0;
            roadSrc.connect(roadLPF);
            roadLPF.connect(roadGain);
            roadGain.connect(masterGain);

            // Drift rubber scrub (warm dual-bandpass resonance)
            driftSrc = ctx.createBufferSource();
            driftSrc.buffer = pinkBuf;
            driftSrc.loop = true;
            driftBP1 = ctx.createBiquadFilter();
            driftBP1.type = 'bandpass';
            driftBP1.frequency.value = 720;
            driftBP1.Q.value = 4.2;
            driftBP2 = ctx.createBiquadFilter();
            driftBP2.type = 'bandpass';
            driftBP2.frequency.value = 1360;
            driftBP2.Q.value = 5.0;
            driftGain = ctx.createGain();
            driftGain.gain.value = 0.0;

            const dMix = ctx.createGain();
            dMix.gain.value = 0.55;
            driftSrc.connect(driftBP1);
            driftSrc.connect(driftBP2);
            driftBP1.connect(driftGain);
            driftBP2.connect(dMix);
            dMix.connect(driftGain);
            driftGain.connect(masterGain);

            oscMain.start();
            oscSub.start();
            rumbleSrc.start();
            purrLfo.start();
            roadSrc.start();
            driftSrc.start();

            unlocked = ctx.state === 'running';
            return true;
        } catch {
            return false;
        }
    }

    function fadeInMaster() {
        if (!ctx || !masterGain || disposed) return;
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(enabled ? 0.65 : 0.0, now + 0.04, 0.12);
    }

    function unlock() {
        if (disposed) return false;
        if (!ensureInit()) return false;
        if (ctx.state === 'suspended') {
            ctx.resume().then(() => {
                unlocked = ctx && ctx.state === 'running';
                if (unlocked) fadeInMaster();
            }).catch(() => {});
        } else {
            unlocked = true;
            fadeInMaster();
        }
        return unlocked;
    }

    function setEnabled(next) {
        enabled = !!next;
        if (enabled) unlock();
        if (ctx && masterGain) {
            const now = ctx.currentTime;
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setTargetAtTime(enabled ? 0.65 : 0.0, now, 0.08);
        }
        return enabled;
    }

    function toggle() {
        return setEnabled(!enabled);
    }

    function isEnabled() {
        return enabled;
    }

    // Muffled sporty exhaust backfire / crackle on gear-shift or lift-off
    function exhaustPop(strength = 0.8) {
        if (disposed || !enabled || !ctx || ctx.state !== 'running') return;
        try {
            const now = ctx.currentTime;
            const o = ctx.createOscillator();
            const f = ctx.createBiquadFilter();
            const g = ctx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(118 + Math.random() * 28, now);
            o.frequency.exponentialRampToValueAtTime(38, now + 0.09);
            f.type = 'lowpass';
            f.frequency.value = 340;
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.11 * strength, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
            o.connect(f);
            f.connect(g);
            g.connect(masterGain);
            o.start(now);
            o.stop(now + 0.12);
        } catch {
            // ignore
        }
    }

    const telemetryOut = { gear: 'N', rpmNorm: 0, popped: false };

    function update(dt, state) {
        telemetryOut.popped = false;
        const {
            speed = 0,
            maxSpd = 26,
            fwd = 0,
            boost = false,
            drifting = false,
            audioType = 'sport4',
        } = state;

        const absSpeed = Math.abs(speed);
        const norm = Math.min(1.25, absSpeed / Math.max(1, maxSpd));

        // Virtual 6-speed gearbox + Reverse/Neutral
        let nextGear = 1;
        let gearRpm = 0;
        if (speed < -0.4) {
            telemetryOut.gear = 'R';
            gearRpm = Math.min(1, absSpeed / 16);
        } else if (absSpeed < 0.35 && Math.abs(fwd) < 0.1) {
            telemetryOut.gear = 'N';
            gearRpm = 0;
        } else {
            if (norm < 0.16) {
                nextGear = 1;
                gearRpm = norm / 0.16;
            } else if (norm < 0.33) {
                nextGear = 2;
                gearRpm = 0.36 + ((norm - 0.16) / 0.17) * 0.64;
            } else if (norm < 0.52) {
                nextGear = 3;
                gearRpm = 0.40 + ((norm - 0.33) / 0.19) * 0.60;
            } else if (norm < 0.72) {
                nextGear = 4;
                gearRpm = 0.44 + ((norm - 0.52) / 0.20) * 0.56;
            } else if (norm < 0.90) {
                nextGear = 5;
                gearRpm = 0.48 + ((norm - 0.72) / 0.18) * 0.52;
            } else {
                nextGear = 6;
                gearRpm = 0.52 + Math.min(0.56, ((norm - 0.90) / 0.35) * 0.56);
            }
            telemetryOut.gear = String(nextGear);
        }

        const profile = CAR_AUDIO_PROFILES[audioType] || CAR_AUDIO_PROFILES.sport4;

        // Detect upshift or throttle lift-off at high speed for subtle sporty exhaust pop
        if (popCooldown > 0) popCooldown -= dt;
        const throttleOn = Math.abs(fwd) > 0.1 ? 1 : 0;
        if (nextGear > currentGear && speed > 5) {
            shiftDip = 0.18;
            if (profile.sportyPops && popCooldown <= 0) {
                popCooldown = 0.45;
                exhaustPop(boost ? 1.0 : 0.65);
                telemetryOut.popped = true;
            }
        } else if (prevThrottle > 0.5 && throttleOn === 0 && speed > 13 && profile.sportyPops && popCooldown <= 0) {
            popCooldown = 0.75;
            exhaustPop(0.75);
            telemetryOut.popped = true;
        }
        currentGear = nextGear;
        prevThrottle = throttleOn;
        shiftDip = Math.max(0, shiftDip - dt * 1.4);

        smoothedThrottle += (throttleOn - smoothedThrottle) * Math.min(1, dt * 6.5);
        const targetRpm = Math.max(0, Math.min(1.12, gearRpm + smoothedThrottle * 0.13 + (boost && absSpeed > 3 ? 0.14 : 0) - shiftDip));
        smoothedRpm += (targetRpm - smoothedRpm) * Math.min(1, dt * 8.0);
        telemetryOut.rpmNorm = Math.min(1, smoothedRpm);

        if (disposed || !ctx || !enabled || ctx.state !== 'running') return telemetryOut;

        if (lastAudioType !== audioType) {
            lastAudioType = audioType;
            oscMain.setPeriodicWave(getWave(audioType, profile.harmonics));
            subGainNode.gain.setTargetAtTime(profile.subGain, ctx.currentTime, 0.06);
            shaper.curve = makeSoftClipCurve(profile.drive);
            boomFilter.frequency.setTargetAtTime(profile.boomHz, ctx.currentTime, 0.08);
            intakeFilter.frequency.setTargetAtTime(profile.intakeHz, ctx.currentTime, 0.08);
        }

        const now = ctx.currentTime;
        const fundHz = profile.idleHz + smoothedRpm * (profile.redlineHz - profile.idleHz);
        oscMain.frequency.setTargetAtTime(fundHz, now, 0.04);
        oscSub.frequency.setTargetAtTime(fundHz * profile.subRatio, now, 0.04);
        purrLfo.frequency.setTargetAtTime(10 + smoothedRpm * 22, now, 0.06);

        // Open intake & exhaust harmonics dynamically with load & boost
        intakeFilter.gain.setTargetAtTime(1.5 + smoothedThrottle * 5.0 + (boost ? 2.5 : 0), now, 0.06);
        const cutoff = profile.lpfIdle + smoothedRpm * (profile.lpfMax - profile.lpfIdle)
            + smoothedThrottle * 115 + (boost && absSpeed > 3 ? 130 : 0);
        engineLPF.frequency.setTargetAtTime(cutoff, now, 0.055);

        // Organic exhaust rumble tracks RPM & throttle
        rumbleBP.frequency.setTargetAtTime(profile.boomHz * (0.85 + smoothedRpm * 0.75), now, 0.06);
        rumbleGain.gain.setTargetAtTime(profile.rumbleGain * (0.28 + smoothedRpm * 0.55 + smoothedThrottle * 0.35), now, 0.06);

        const activity = Math.min(1, smoothedRpm * 0.70 + smoothedThrottle * 0.36);
        const engVol = profile.engineGain * (0.20 + activity * 0.85) * (1 - shiftDip * 0.55);
        engineGain.gain.setTargetAtTime(engVol, now, 0.055);

        // Asphalt tire roll & soft wind rush
        const roadVol = Math.min(0.14, (absSpeed / 30) * 0.095 + (boost && absSpeed > 6 ? 0.04 : 0));
        roadLPF.frequency.setTargetAtTime(175 + absSpeed * 19 + (boost ? 210 : 0), now, 0.08);
        roadGain.gain.setTargetAtTime(roadVol, now, 0.08);

        // Tire rubber scrub when drifting
        const driftVol = drifting ? Math.min(0.09, 0.028 + (absSpeed / 28) * 0.062) : 0.0;
        driftBP1.frequency.setTargetAtTime(680 + Math.min(280, absSpeed * 10), now, 0.05);
        driftBP2.frequency.setTargetAtTime(1280 + Math.min(420, absSpeed * 14), now, 0.05);
        driftGain.gain.setTargetAtTime(driftVol, now, 0.05);

        return telemetryOut;
    }

    function horn() {
        if (disposed || !enabled) return;
        if (!ensureInit()) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        try {
            // Classic French dual-tone F4 + A4 brassy horn
            const now = ctx.currentTime;
            const filt = ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.value = 1120;
            filt.Q.value = 1.5;

            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.15, now + 0.028);
            g.gain.setValueAtTime(0.14, now + 0.24);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

            filt.connect(g);
            g.connect(masterGain);

            [349.23, 440.0].forEach((freq) => {
                const o = ctx.createOscillator();
                o.type = 'triangle';
                o.frequency.value = freq;
                const o2 = ctx.createOscillator();
                o2.type = 'sine';
                o2.frequency.value = freq * 2;
                const subG = ctx.createGain();
                subG.gain.value = 0.24;
                o.connect(filt);
                o2.connect(subG);
                subG.connect(filt);
                o.start(now);
                o2.start(now);
                o.stop(now + 0.4);
                o2.stop(now + 0.4);
            });
        } catch {
            // ignore
        }
    }

    function bump(intensity = 0.7) {
        if (disposed || !enabled || !ctx || ctx.state !== 'running') return;
        try {
            const now = ctx.currentTime;
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'sine';
            o.frequency.setValueAtTime(98, now);
            o.frequency.exponentialRampToValueAtTime(32, now + 0.14);
            g.gain.setValueAtTime(0.22 * Math.min(1, intensity), now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
            o.connect(g);
            g.connect(masterGain);
            o.start(now);
            o.stop(now + 0.19);
        } catch {
            // ignore
        }
    }

    function playBell(freq, startOffset, dur, vol = 0.12) {
        if (disposed || !enabled || !ctx) return;
        const now = ctx.currentTime + startOffset;
        const o = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const g = ctx.createGain();
        const g2 = ctx.createGain();
        o.type = 'sine';
        o2.type = 'triangle';
        o.frequency.setValueAtTime(freq, now);
        o2.frequency.setValueAtTime(freq * 2, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        g2.gain.value = 0.14;
        o.connect(g);
        o2.connect(g2);
        g2.connect(g);
        g.connect(masterGain);
        o.start(now);
        o2.start(now);
        o.stop(now + dur + 0.02);
        o2.stop(now + dur + 0.02);
    }

    function startRace() {
        if (disposed || !enabled) return;
        if (!ensureInit()) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        try {
            playBell(440, 0.0, 0.16, 0.10);
            playBell(554.37, 0.13, 0.16, 0.10);
            playBell(659.25, 0.26, 0.30, 0.13);
        } catch {
            // ignore
        }
    }

    function checkpoint(idx = 0, total = 7) {
        if (disposed || !enabled) return;
        if (!ensureInit()) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        try {
            const lift = Math.pow(2, (idx / Math.max(1, total)) * 0.35);
            playBell(523.25 * lift, 0.0, 0.18, 0.11);
            playBell(783.99 * lift, 0.08, 0.28, 0.13);
        } catch {
            // ignore
        }
    }

    function victory() {
        if (disposed || !enabled) return;
        if (!ensureInit()) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        try {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            notes.forEach((f, i) => {
                playBell(f, i * 0.095, i === notes.length - 1 ? 0.55 : 0.22, 0.13);
            });
        } catch {
            // ignore
        }
    }

    function dispose() {
        disposed = true;
        try {
            if (oscMain) oscMain.stop();
            if (oscSub) oscSub.stop();
            if (rumbleSrc) rumbleSrc.stop();
            if (purrLfo) purrLfo.stop();
            if (roadSrc) roadSrc.stop();
            if (driftSrc) driftSrc.stop();
            if (ctx && ctx.state !== 'closed') ctx.close();
        } catch {
            // ignore
        }
        ctx = null;
    }

    return {
        unlock,
        setEnabled,
        toggle,
        isEnabled,
        update,
        exhaustPop,
        horn,
        bump,
        startRace,
        checkpoint,
        victory,
        dispose,
    };
}
