// Runs one search in its own thread, so a few seconds of arithmetic never hold up the website.
import { parentPort, workerData } from "node:worker_threads";
import { optimize, tryOwn } from "./optimizer.mjs";

const { bars, job } = workerData;
parentPort.postMessage(job.p ? tryOwn(bars, job) : optimize(bars, job));
