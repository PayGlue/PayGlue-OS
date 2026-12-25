/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { useId } from 'vue';
const { defineProps, withDefaults, } = {};
const __VLS_props = withDefaults(defineProps(), { size: 'md', theme: 'light' });
const GLUE_CLASS = {
    light: 'text-slate-900',
    dark: 'text-white',
    auto: 'text-slate-900 dark:text-white',
};
// "Pay" lightens on a dark ground too: indigo-600 is tuned for contrast on
// white and reads muddy on slate-900, the same reason the mark's gradient
// starts pale and darkens rather than sitting at one flat indigo.
const PAY_CLASS = {
    light: 'text-indigo-600',
    dark: 'text-indigo-400',
    auto: 'text-indigo-600 dark:text-indigo-400',
};
// Gradient ids must be unique per instance: this component renders more than
// once on some pages (nav plus footer), and two <svg> with the same
// gradient id silently share one definition in most browsers.
const uid = useId();
const __VLS_defaults = { size: 'md', theme: 'light' };
void __VLS_defaults;
const __VLS_ctx = {
    ...{},
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
void __VLS_ctx, __VLS_components, __VLS_intrinsics, __VLS_directives;
void {};
void {};
const __VLS_dotValueBindings = () => ({
    PAY_CLASS: {},
    GLUE_CLASS: {},
});
const __VLS_template = () => {
    const { PAY_CLASS, GLUE_CLASS } = __VLS_dotValueBindings();
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "inline-flex items-center gap-2.5" },
    });
    /** @type {__VLS_StyleScopedClasses['inline-flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['gap-2.5']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "relative flex-shrink-0" },
        ...{ class: (__VLS_ctx.size === 'sm' ? 'h-5 w-5' : __VLS_ctx.size === 'lg' ? 'h-10 w-10' : 'h-7 w-7') },
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-shrink-0']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
        viewBox: "70 70 386 386",
        xmlns: "http://www.w3.org/2000/svg",
        ...{ class: "h-full w-full" },
        role: "img",
        'aria-label': "PayGlue",
    });
    /** @type {__VLS_StyleScopedClasses['h-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.defs, __VLS_intrinsics.defs)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.linearGradient, __VLS_intrinsics.linearGradient)({
        id: (`${__VLS_unwrap(uid, {})[0]}-arc`),
        x1: "0.86",
        y1: "0.08",
        x2: "0.14",
        y2: "0.92",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.stop)({
        offset: "0",
        'stop-color': "#818cf8",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.stop)({
        offset: "0.5",
        'stop-color': "#6366f1",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.stop)({
        offset: "1",
        'stop-color': "#4f46e5",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.linearGradient, __VLS_intrinsics.linearGradient)({
        id: (`${__VLS_unwrap(uid, {})[0]}-mark`),
        x1: "0.1",
        y1: "0",
        x2: "0.9",
        y2: "1",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.stop)({
        offset: "0",
        'stop-color': "#c7d2fe",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.stop)({
        offset: "1",
        'stop-color': "#818cf8",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        d: "M 247.47 93.22 L 241.21 93.5 L 234.96 94.03 L 228.73 94.79 L 222.53 95.79 L 216.37 97.03 L 210.25 98.51 L 204.18 100.23 L 198.18 102.17 L 192.25 104.35 L 186.41 106.76 L 180.66 109.39 L 175 112.25 L 169.45 115.32 L 164.03 118.61 L 158.72 122.11 L 153.55 125.81 L 148.52 129.71 L 143.64 133.81 L 138.91 138.09 L 134.35 142.56 L 129.96 147.21 L 125.75 152.02 L 121.72 157 L 117.88 162.13 L 114.23 167.42 L 110.79 172.84 L 107.56 178.4 L 104.54 184.08 L 101.74 189.88 L 99.16 195.79 L 96.81 201.81 L 94.68 207.91 L 92.79 214.1 L 91.14 220.36 L 89.73 226.68 L 88.56 233.06 L 87.64 239.49 L 86.96 245.96 L 86.54 252.45 L 86.36 258.96 L 86.43 265.48 L 86.75 272 L 87.33 278.51 L 88.15 284.99 L 89.23 291.45 L 90.55 297.87 L 92.12 304.23 L 93.93 310.54 L 95.99 316.78 L 98.29 322.95 L 100.82 329.02 L 103.59 335 L 106.59 340.88 L 109.82 346.64 L 113.27 352.27 L 116.93 357.78 L 120.81 363.15 L 124.9 368.37 L 129.19 373.43 L 133.67 378.33 L 138.34 383.06 L 143.2 387.61 L 148.23 391.97 L 153.43 396.14 L 158.79 400.11 L 164.31 403.88 L 169.97 407.44 L 175.77 410.78 L 181.7 413.89 L 187.75 416.78 L 193.92 419.44 L 200.18 421.86 L 206.54 424.04 L 212.99 425.98 L 219.51 427.66 L 226.1 429.1 L 232.74 430.29 L 239.44 431.22 L 246.17 431.89 L 252.92 432.31 L 259.7 432.46 L 266.48 432.36 L 273.26 431.99 L 280.02 431.36 L 286.76 430.48 L 293.47 429.33 L 300.14 427.92 L 306.76 426.26 L 313.31 424.35 L 319.79 422.18 L 326.19 419.76 L 332.49 417.09 L 338.7 414.19 L 344.79 411.04 L 350.77 407.66 L 356.61 404.05 L 362.32 400.21 L 367.88 396.15 L 373.29 391.88 L 378.53 387.4 L 383.6 382.72 L 388.5 377.84 L 393.2 372.77 L 397.72 367.52 L 402.03 362.1 L 406.13 356.5 L 410.02 350.75 L 413.69 344.85 L 417.13 338.81 L 420.34 332.63 L 423.32 326.33 L 426.05 319.92 L 428.54 313.4 L 430.77 306.78 L 432.76 300.07 L 434.48 293.29 L 435.94 286.44 L 437.15 279.53 L 438.08 272.57 L 438.75 265.58 A 33 33 0 0 0 372.84 262.12 L 372.68 266.62 L 372.36 271.11 L 371.85 275.6 L 371.18 280.06 L 370.33 284.51 L 369.31 288.92 L 368.13 293.3 L 366.77 297.63 L 365.24 301.92 L 363.55 306.15 L 361.69 310.32 L 359.67 314.42 L 357.5 318.44 L 355.16 322.38 L 352.68 326.24 L 350.04 330 L 347.26 333.67 L 344.33 337.23 L 341.27 340.67 L 338.07 344.01 L 334.74 347.22 L 331.28 350.3 L 327.7 353.26 L 324.01 356.08 L 320.21 358.76 L 316.3 361.29 L 312.29 363.67 L 308.19 365.91 L 304 367.98 L 299.72 369.9 L 295.37 371.65 L 290.95 373.23 L 286.46 374.65 L 281.92 375.9 L 277.33 376.97 L 272.69 377.86 L 268.02 378.58 L 263.31 379.12 L 258.59 379.47 L 253.84 379.65 L 249.09 379.64 L 244.33 379.45 L 239.58 379.08 L 234.84 378.52 L 230.11 377.78 L 225.42 376.86 L 220.75 375.75 L 216.13 374.47 L 211.55 373.01 L 207.03 371.37 L 202.56 369.56 L 198.17 367.57 L 193.85 365.41 L 189.6 363.09 L 185.45 360.6 L 181.39 357.95 L 177.42 355.14 L 173.57 352.17 L 169.82 349.06 L 166.2 345.8 L 162.69 342.4 L 159.32 338.87 L 156.08 335.2 L 152.98 331.4 L 150.02 327.48 L 147.21 323.45 L 144.56 319.31 L 142.06 315.06 L 139.73 310.71 L 137.56 306.27 L 135.56 301.75 L 133.74 297.15 L 132.09 292.47 L 130.62 287.73 L 129.33 282.92 L 128.23 278.07 L 127.31 273.17 L 126.58 268.23 L 126.04 263.27 L 125.69 258.27 L 125.53 253.27 L 125.56 248.25 L 125.79 243.23 L 126.21 238.22 L 126.83 233.22 L 127.63 228.25 L 128.63 223.3 L 129.82 218.38 L 131.2 213.51 L 132.77 208.7 L 134.52 203.93 L 136.46 199.24 L 138.58 194.61 L 140.88 190.07 L 143.35 185.61 L 146 181.24 L 148.81 176.98 L 151.8 172.82 L 154.94 168.77 L 158.24 164.84 L 161.7 161.04 L 165.3 157.36 L 169.04 153.83 L 172.93 150.43 L 176.94 147.19 L 181.09 144.09 L 185.35 141.16 L 189.73 138.39 L 194.22 135.78 L 198.81 133.35 L 203.49 131.09 L 208.27 129.01 L 213.12 127.11 L 218.06 125.4 L 223.06 123.88 L 228.12 122.55 L 233.24 121.41 L 238.4 120.47 L 243.6 119.73 L 248.83 119.19 A 13 13 0 0 0 247.47 93.22 Z",
        fill: (`url(#${__VLS_unwrap(uid, {})[0]}-arc)`),
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
        d: "M 362.07 93.93 L 418.07 149.93 L 362.07 205.93 L 306.07 149.93 Z",
        fill: (`url(#${__VLS_unwrap(uid, {})[0]}-mark)`),
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.circle)({
        cx: "256",
        cy: "256",
        r: "30",
        fill: (`url(#${__VLS_unwrap(uid, {})[0]}-mark)`),
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: "font-extrabold tracking-tight" },
        ...{ class: (__VLS_ctx.size === 'sm' ? 'text-sm' : __VLS_ctx.size === 'lg' ? 'text-2xl' : 'text-base') },
    });
    /** @type {__VLS_StyleScopedClasses['font-extrabold']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-tight']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: (PAY_CLASS.value[__VLS_ctx.theme]) },
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
        ...{ class: (GLUE_CLASS.value[__VLS_ctx.theme]) },
    });
    // @ts-ignore
    [size, size, size, size, uid, uid, uid, uid, uid, PAY_CLASS, theme, theme, GLUE_CLASS,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({
    __typeProps: {},
    props: {},
});
export default {};
