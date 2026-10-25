const libraryService = require('../services/libraryService');
const { readPositiveInt } = require('../validators/libraryValidators');

async function listUniversities(req, res) {
  res.json({ data: await libraryService.listUniversities() });
}

async function listCourses(req, res) {
  const universityId = readPositiveInt(req.query.university_id);
  res.json({ data: await libraryService.listCourses(universityId) });
}

async function listMaterials(req, res) {
  const courseId = readPositiveInt(req.query.course_id);
  res.json({ data: await libraryService.listApprovedMaterials(courseId) });
}

async function listMine(req, res) {
  res.json({ data: await libraryService.listMyMaterials(req.user.user_id) });
}

async function submit(req, res) {
  const material = await libraryService.submitMaterial(req.user, {
    courseId: readPositiveInt(req.body.course_id),
    title: req.body.title,
    description: req.body.description,
    file: {
      path: req.file.path,
      originalName: req.file.originalname,
      storageKey: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
    },
  });
  res.status(201).json({ data: material });
}

async function download(req, res) {
  const { absolutePath, fileName } = await libraryService.getMaterialFile(req.user, Number(req.params.id));
  res.download(absolutePath, fileName);
}

module.exports = { listUniversities, listCourses, listMaterials, listMine, submit, download };