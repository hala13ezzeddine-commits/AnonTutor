const adminLibraryService = require('../services/adminLibraryService');

async function createUniversity(req, res) {
  const university = await adminLibraryService.createUniversity(req.user, req.body.name);
  res.status(201).json({ data: university });
}

async function createCourse(req, res) {
  const course = await adminLibraryService.createCourse(req.user, {
    universityId: req.body.university_id,
    courseCode: req.body.course_code,
    title: req.body.title,
  });
  res.status(201).json({ data: course });
}

async function listForReview(req, res) {
  const materials = await adminLibraryService.listMaterialsForReview(req.query.status || 'pending');
  res.json({ data: materials });
}

async function review(req, res) {
  const material = await adminLibraryService.reviewMaterial(req.user, Number(req.params.id), {
    status: req.body.status,
    note: req.body.note,
  });
  res.json({ data: material });
}

module.exports = { createUniversity, createCourse, listForReview, review };