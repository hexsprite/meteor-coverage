import CoverageData from '../services/coverage-data';
import Core from '../services/core';
import Conf from '../context/conf';
import fs from 'fs';
import path from 'path';
import ReportCommon from './report-common';
import Log from './../context/log';
const ReportImpl = Npm.require('istanbul-reports');
const { execSync } = Npm.require('child_process');

export default class {
  constructor(res, options) {
    this.res = res;
    this.options = options;
    this.prefix = options.prefix;
    this.options.subdir = this.options.path;
  }

  generate() {
    const folderPath = this.options.path;
    const coverage = Core.getCoverageObject();

    /* istanbul ignore else */
    if (!(coverage && Object.keys(coverage).length > 0)) {
      this.res.statusCode = 500;
      return this.res.end('{"type":"failed", "message": "No coverage information have been collected"}');
    }

    try {
      // Step 1: Generate lcov.info file
      const lcovPath = path.join(folderPath, 'lcov.info');
      this.generateLcovFile(coverage, lcovPath);
      Log.info('Generated lcov.info at', lcovPath);

      // Step 2: Use genhtml to create HTML report
      ReportCommon.checkDirectory(folderPath);

      // Check if genhtml is available
      try {
        execSync('which genhtml', { stdio: 'ignore' });
      } catch (e) {
        this.res.statusCode = 500;
        return this.res.end('{"type":"failed", "message": "genhtml not found. Install with: brew install lcov"}');
      }

      const htmlOutputPath = folderPath;
      const cmd = `genhtml "${lcovPath}" -o "${htmlOutputPath}" --title "Coverage Report" --ignore-errors category --quiet`;

      Log.info('Running genhtml:', cmd);
      execSync(cmd, {
        stdio: 'inherit',
        cwd: Conf.COVERAGE_APP_FOLDER
      });

      Log.info('HTML report generated at', htmlOutputPath);
      this.res.end('{"type":"success"}');
    } catch (e) {
      Log.error('Failed to generate HTML report:', e.message);
      console.error(e, e.stack);
      this.res.statusCode = 500;
      this.res.end('{"type":"failed", "message": "' + e.message + '"}');
    }
  }

  generateLcovFile(coverage, lcovPath) {
    // Use istanbul's lcovonly reporter to generate the file
    const lcovReporter = ReportImpl.create('lcovonly', {
      file: lcovPath
    });

    const context = ReportCommon.getContext(lcovPath);
    let childs = CoverageData.getLcovonlyReport(coverage);

    lcovReporter.onStart(null, context);

    for (let i = 0; i < childs.length; i++) {
      // Remove the COVERAGE_APP_FOLDER from the filepath
      childs[i].fileCoverage.data.path = childs[i].fileCoverage.data.path.replace(Conf.COVERAGE_APP_FOLDER, '');
      lcovReporter.onDetail(childs[i]);
    }

    lcovReporter.onEnd();
  }
}
