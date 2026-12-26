import { projectFutures, type ProjectionInput } from './century-projection';

self.onmessage = ({ data }: MessageEvent<ProjectionInput>) => {
  self.postMessage(projectFutures(data));
};
