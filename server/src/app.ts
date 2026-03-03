import express from 'express';
import cookieParser from 'cookie-parser';
import authRouter from './auth/auth.routes.js';
import teamRouter from './team/team.routes.js';
import channelRouter, { channelReadRouter } from './channel/channel.routes.js';
import messageRouter from './chat/message.routes.js';

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use('/api/auth', authRouter);
app.use('/api/teams', teamRouter);
app.use('/api/teams/:teamId/channels', channelRouter);
app.use('/api/channels/:channelId/messages', messageRouter);
app.use('/api/channels', channelReadRouter);

export default app;
