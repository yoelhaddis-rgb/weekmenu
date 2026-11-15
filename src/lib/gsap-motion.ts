import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { GSAP_EASE, MOTION } from "./motion";

// Dezelfde easing als in de CSS (MOTION.ease), zodat GSAP en CSS-beweging als één geheel aanvoelen.
gsap.registerPlugin(CustomEase);
// CustomEase kent de vorm "x1,y1,x2,y2" (de getallen uit cubic-bezier(...)).
CustomEase.create(GSAP_EASE, MOTION.ease.replace(/^cubic-bezier\(|\)$/g, "").replace(/\s+/g, ""));
