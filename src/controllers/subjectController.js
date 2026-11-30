//http in and out 
const subjectService = require('../services/subjectService');

async function list(req, res) {
  const subjects = await subjectService.listSubjects();
  res.json({ data: subjects });
}

async function getOne(req, res) {
  const subject = await subjectService.getSubject(Number(req.params.id));
  res.json({ data: subject });
}

async function create(req, res) {
  const subject = await subjectService.createSubject(req.user, req.body.name);
  res.status(201).json({ data: subject });
}

module.exports = { list, getOne, create };