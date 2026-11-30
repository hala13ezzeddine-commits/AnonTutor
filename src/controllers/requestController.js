const requestService = require('../services/requestService');

async function create(req, res) {
  const request = await requestService.createHelpRequest(req.user.user_id, {
    subjectId: req.body.subject_id,
    description: req.body.description,
    deadline: req.body.deadline,
    budget: req.body.budget,
    helpMode: req.body.help_mode,
    liveStart: req.body.session_start,
    liveEnd: req.body.session_end,
  });
  res.status(201).json({ data: request });
}

async function listMine(req, res) {
  const requests = await requestService.listMyRequests(req.user.user_id);
  res.json({ data: requests });
}

async function getOne(req, res) {
  const request = await requestService.getRequest(req.user, Number(req.params.id));
  res.json({ data: request });
}

async function changeStatus(req, res) {
  const request = await requestService.cancelRequest(req.user, Number(req.params.id));
  res.json({ data: request });
}

async function uploadFiles(req, res) {
  // Translate multer's file objects into plain data for the service.
  const files = (req.files || []).map((f) => ({
    path: f.path,
    originalName: f.originalname,
    storageKey: f.filename,
    mimeType: f.mimetype,
    sizeBytes: f.size,
  }));
  const request = await requestService.attachFiles(req.user, Number(req.params.id), files);
  res.status(201).json({ data: request });
}

async function downloadFile(req, res) {
  const { absolutePath, fileName } = await requestService.getFileForDownload(
    req.user,
    Number(req.params.id),
    Number(req.params.fileId)
  );
  res.download(absolutePath, fileName);
}

module.exports = { create, listMine, getOne, changeStatus, uploadFiles, downloadFile };