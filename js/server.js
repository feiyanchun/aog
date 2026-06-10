// ============================================================
//  航材租赁系统 - 后端 REST 服务
//  Node.js + Express + MySQL
// ============================================================
const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

// 加载 .env 文件（支持 MYSQL_HOST/PORT/USER/PASSWORD）
const envPath = path.resolve(__dirname, "..", "..", ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
  console.log("📄 已加载 .env 配置文件");
}

const app = express();
const PORT = 3000;

// 中间件
app.use(cors());
app.use(express.json());

// ============================================================
//  MySQL 连接配置
// ============================================================
const db = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: parseInt(process.env.MYSQL_PORT || "3307", 10),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "aog",
  charset: "utf8mb4",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// 测试数据库连接
db.getConnection((err, conn) => {
  if (err) {
    console.error("❌ 数据库连接失败:", err.message);
    return;
  }
  console.log("✅ 数据库连接成功 (aog)");
  conn.release();
});

// ============================================================
//  工具函数：生成合同编号 (HT + 日期 + 3位序号)
//  格式: HT20250101001
// ============================================================
function generateContractNo(callback) {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  const prefix = `HT${y.toString().slice(2)}${m}${d}`; // HT + YYMMDD = 8字符

  const sql = `SELECT MAX(ZHTNO) AS maxNo FROM zzlt008 WHERE ZHTNO LIKE ?`;
  db.query(sql, [`${prefix}%`], (err, results) => {
    if (err) {
      console.error(
        "生成合同编号SQL错误:",
        err.code,
        err.errno,
        err.sqlMessage,
      );
      callback(err, null);
      return;
    }
    let seq = 1;
    if (results.length > 0 && results[0].maxNo) {
      const lastSeq = parseInt(results[0].maxNo.slice(-4), 10);
      seq = lastSeq + 1;
    }
    const contractNo = `${prefix}${String(seq).padStart(4, "0")}`;
    callback(null, contractNo);
  });
}

// ============================================================
//  POST /api/contract/save  - 保存合同（含抬头+供方+需方）
// ============================================================
app.post("/api/contract/save", (req, res) => {
  const data = req.body;

  // ====================== 参数校验 ======================
  if (!data.contractType) {
    return res.json({ success: false, message: "合同类型不能为空" });
  }
  if (!data.partNo) {
    return res.json({ success: false, message: "件号不能为空" });
  }
  if (!data.partDesc) {
    return res.json({ success: false, message: "件号描述不能为空" });
  }
  if (!data.createDate) {
    return res.json({ success: false, message: "创建日期不能为空" });
  }
  if (!data.contractDate) {
    return res.json({ success: false, message: "合同日期不能为空" });
  }
  if (!data.companyCode) {
    return res.json({ success: false, message: "公司代码不能为空" });
  }
  if (!data.supplierCustCode) {
    return res.json({ success: false, message: "供方客户代码不能为空" });
  }
  if (!data.demCompanyCode) {
    return res.json({ success: false, message: "需方公司代码不能为空" });
  }
  if (!data.demCustCode) {
    return res.json({ success: false, message: "需方客户代码不能为空" });
  }

  // ====================== 生成合同编号 ======================
  generateContractNo((err, contractNo) => {
    if (err) {
      return res.json({
        success: false,
        message: "生成合同编号失败: " + err.message,
      });
    }

    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    // ====================== 1. 合同抬头表 zzlt008 ======================
    const sql008 = `INSERT INTO zzlt008 (
            ZHTNO, ZHTYP, ERDAT, ERTIM,
            BUKRS, BUTXT, ZHTDAT, ZHTBM, ZYWY,
            MATNR, MAKTX, SERNR, MENGE, MEINS,
            ZEMODEL, ZSTORT, ZZJTYP,
            ZCURRPRICE, ZCURRPRICE1, ZOHTPRICE,
            WAERS, BZ, ZEXCEPTION,
            ZJXDATE, ZJXBS, ZFBRY,
            ZYCXZJE, ZFLG_ZYQC, ZCSHTWC, ZJGYJWC,
            ZXGFBJ, ZZJZT, ZMRT, REMARKS,
            ZHTDMK, ZCCQHT, ZLOCKHT, ZSYQC,
            ZFLG_CH, ZBATCH,
            ZQYDNO, ZQYDXM
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    const params008 = [
      contractNo, // ZHTNO
      data.contractType || "", // ZHTYP
      data.createDate || currentDate, // ERDAT
      currentTime, // ERTIM
      data.companyCode || "", // BUKRS
      data.companyName || "", // BUTXT
      data.contractDate || currentDate, // ZHTDAT
      data.department || "", // ZHTBM
      data.salesman || "", // ZYWY
      data.partNo || "", // MATNR
      data.partDesc || "", // MAKTX
      data.serialNo || "", // SERNR
      data.quantity ? parseFloat(data.quantity) : 0, // MENGE
      data.baseUnit || "", // MEINS
      data.engineModel || "", // ZEMODEL
      data.partStatus || "", // ZSTORT
      data.certType || "", // ZZJTYP
      data.boeingPrice ? parseFloat(data.boeingPrice) : 0, // ZCURRPRICE
      data.otherPrice ? parseFloat(data.otherPrice) : 0, // ZCURRPRICE1
      data.airbusPrice ? parseFloat(data.airbusPrice) : 0, // ZOHTPRICE
      data.currency || "", // WAERS
      data.remarks || "", // BZ
      "", // ZEXCEPTION
      currentDate, // ZJXDATE
      "", // ZJXBS
      data.salesman || "", // ZFBRY
      0, // ZYCXZJE
      "", // ZFLG_ZYQC
      "", // ZCSHTWC
      "", // ZJGYJWC
      "", // ZXGFBJ
      "", // ZZJZT
      "", // ZMRT
      "", // REMARKS
      "", // ZHTDMK
      "", // ZCCQHT
      "", // ZLOCKHT
      "", // ZSYQC
      "", // ZFLG_CH
      "", // ZBATCH
      "", // ZQYDNO
      "", // ZQYDXM
    ];

    // ====================== 2. 供方信息表 zzlt010 ======================
    const sql010 = `INSERT INTO zzlt010 (
            ZHTNO, BUKRS, ZZMCDM, ZZMCDM1,
            LIFNR, LIFNR1, ZGFHT, EBELN, ZFYZT,
            ZGFSHR, ZGFJBR, ZGFJCR,
            ZGFZGJ, ZYGJZ, ZGFQRJ,
            ZYFZJ, ZQTYSJ, ZZEJ,
            ZJSBJ, ZGFSXFY, ZZJZXS,
            ZGFSDAT, ZGFEDAT, ZGFDATS,
            ZGFBTX, ZGFJEBJ,
            WAERS, ZXSTYP,
            ZQYDBZ, ZGFBJDAT,
            ZGFSTA, ZGFMAT,
            ZGFYC, ZEXCEPTION
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    const params010 = [
      contractNo, // ZHTNO
      data.companyCode || "", // BUKRS
      "", // ZZMCDM
      "", // ZZMCDM1
      data.supplierCustCode || "", // LIFNR 供方客户代码
      data.actualSupplierCode || "", // LIFNR1 实际供方代码
      data.supplierContractNo || "", // ZGFHT 供方合同号
      "", // EBELN
      data.shipmentEntity || "", // ZFYZT 发运主体
      "", // ZGFSHR
      data.supplierAgent || "", // ZGFJBR 供方经办人
      data.supplierDecisionMaker || "", // ZGFJCR 供方决策人
      data.supplierEstPrice ? parseFloat(data.supplierEstPrice) : 0, // ZGFZGJ 供方暂估价
      data.estRent ? parseFloat(data.estRent) : 0, // ZYGJZ 预估出租金
      data.supplierConfirmedPrice ? parseFloat(data.supplierConfirmedPrice) : 0, // ZGFQRJ 供方确认价
      data.payableRent ? parseFloat(data.payableRent) : 0, // ZYFZJ 应付租金
      data.payableOtherFee ? parseFloat(data.payableOtherFee) : 0, // ZQTYSJ 应付其他费用
      data.payableTotal ? parseFloat(data.payableTotal) : 0, // ZZEJ 应付总额
      data.settlementPrice ? parseFloat(data.settlementPrice) : 0, // ZJSBJ 结算价
      data.repairCost ? parseFloat(data.repairCost) : 0, // ZGFSXFY 送修费用
      data.leaseFactor ? parseFloat(data.leaseFactor) : 0, // ZZJZXS 租赁系数
      data.rentStartDate || null, // ZGFSDAT 出租开始日期
      data.rentEndDate || null, // ZGFEDAT 出租结束日期
      data.rentDays ? String(data.rentDays) : "0", // ZGFDATS 出租天数
      data.supplierAmortized ? "X" : "", // ZGFBTX 供方被摊销
      data.supplierAmountExcluded ? "X" : "", // ZGFJEBJ 供方金额不计
      data.currencyType || "", // WAERS 币种
      mapCode("factorType", data.factorType), // ZXSTYP 系数类型
      data.supplierQuoteRemark || "", // ZQYDBZ 供方报价备注
      data.quoteSubmitDate || null, // ZGFBJDAT 供方报价提交日期
      mapCode("supplierStatus", data.supplierStatus), // ZGFSTA 供方状态
      data.supplierPartNo || "", // ZGFMAT 供方件号
      0, // ZGFYC
      "", // ZEXCEPTION
    ];

    // ====================== 3. 租房(需方)信息表 zzlt009 ======================
    const sql009 = `INSERT INTO zzlt009 (
            ZHTNO, BUKRS, ZZMCDM,
            KUNNR, ZXFHT, EBELN,
            ZXFSHR, ZXFJBR, ZXFJCR,
            ZXFZGJ, ZXFQRJ,
            ZYGZJ, ZYSZJ, ZQTYSJ, ZZEJ,
            ZXFSDAT, ZXFEDAT, ZXFDATS,
            ZXSTYP,
            WAERS,
            ZYSFY, ZFYYF, ZXFSXFY,
            ZZJZXS,
            ZBJGSSM, ZBJGS,
            ZXFSTA,
            ZEXCEPTION,
            ZXFBTX, ZXFJEBJ
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    const params009 = [
      contractNo, // ZHTNO
      data.demCompanyCode || "", // BUKRS
      "", // ZZMCDM
      data.demCustCode || "", // KUNNR 需方客户代码
      data.demContractNo || "", // ZXFHT 需方合同号
      "", // EBELN
      data.quoteRecipient || "", // ZXFSHR 报价收件人
      data.demAgent || "", // ZXFJBR 需方经办人
      data.demDecisionMaker || "", // ZXFJCR 需方决策人
      data.demEstPrice ? parseFloat(data.demEstPrice) : 0, // ZXFZGJ 需方暂估价
      data.demConfirmedPrice ? parseFloat(data.demConfirmedPrice) : 0, // ZXFQRJ 需方确认价
      data.estRental ? parseFloat(data.estRental) : 0, // ZYGZJ 预估承租金
      data.receivableRent ? parseFloat(data.receivableRent) : 0, // ZYSZJ 应收租金
      data.receivableOtherFee ? parseFloat(data.receivableOtherFee) : 0, // ZQTYSJ 应收其他费用
      data.receivableTotal ? parseFloat(data.receivableTotal) : 0, // ZZEJ 应收总额
      data.leaseStartDate || null, // ZXFSDAT 承租开始日期
      data.leaseEndDate || null, // ZXFEDAT 承租结束日期
      data.leaseDays ? String(data.leaseDays) : "0", // ZXFDATS 承租天数
      mapCode("demFactorType", data.demFactorType), // ZXSTYP 系数类型
      data.demCurrency || "", // WAERS 币种
      data.shipFreight ? parseFloat(data.shipFreight) : 0, // ZYSFY 发运运费
      data.returnFreight ? parseFloat(data.returnFreight) : 0, // ZFYYF 返运运费
      data.demRepairCost ? parseFloat(data.demRepairCost) : 0, // ZXFSXFY 需方送修费用
      data.demLeaseFactor ? parseFloat(data.demLeaseFactor) : 0, // ZZJZXS 租赁系数
      data.quoteRemark || "", // ZBJGSSM 报价单备注
      data.quoteFormula || "", // ZBJGS 报价公式
      mapCode("demStatus", data.demStatus), // ZXFSTA 需方状态
      "", // ZEXCEPTION
      "", // ZXFBTX
      "", // ZXFJEBJ
    ];

    // ====================== 执行事务 ======================
    db.getConnection((err, conn) => {
      if (err) {
        console.error("获取连接失败:", err);
        return res.json({
          success: false,
          message: "数据库连接失败: " + err.message,
        });
      }

      conn.beginTransaction((err) => {
        if (err) {
          conn.release();
          return res.json({
            success: false,
            message: "启动事务失败: " + err.message,
          });
        }

        // 1. 插入合同抬头
        conn.query(sql008, params008, (err, result008) => {
          if (err) {
            return conn.rollback(() => {
              conn.release();
              console.error("插入zzlt008失败:", err);
              res.json({
                success: false,
                message: "保存合同抬头失败: " + err.message,
              });
            });
          }

          // 2. 插入供方信息
          conn.query(sql010, params010, (err, result010) => {
            if (err) {
              return conn.rollback(() => {
                conn.release();
                console.error("插入zzlt010失败:", err);
                res.json({
                  success: false,
                  message: "保存供方信息失败: " + err.message,
                });
              });
            }

            // 3. 插入需方信息
            conn.query(sql009, params009, (err, result009) => {
              if (err) {
                return conn.rollback(() => {
                  conn.release();
                  console.error("插入zzlt009失败:", err);
                  res.json({
                    success: false,
                    message: "保存需方信息失败: " + err.message,
                  });
                });
              }

              // 提交事务
              conn.commit((err) => {
                if (err) {
                  return conn.rollback(() => {
                    conn.release();
                    console.error("提交事务失败:", err);
                    res.json({
                      success: false,
                      message: "提交事务失败: " + err.message,
                    });
                  });
                }
                conn.release();
                console.log(`✅ 合同 ${contractNo} 保存成功`);
                res.json({
                  success: true,
                  message: "合同保存成功",
                  contractNo: contractNo,
                });
              });
            });
          });
        });
      });
    });
  });
});

// ============================================================
//  GET /api/contract/nextNo  - 获取下一个合同编号（预生成）
// ============================================================
app.get("/api/contract/nextNo", (req, res) => {
  generateContractNo((err, contractNo) => {
    if (err) {
      return res.json({ success: false, message: err.message });
    }
    res.json({ success: true, contractNo });
  });
});

// ============================================================
//  GET /api/contract/query  - 合同查询（支持多条件筛选）
// ============================================================
app.get("/api/contract/query", (req, res) => {
  const {
    partNo, // 件号 (MATNR)
    contractNo, // 合同号 (ZHTNO)
    createDateFrom, // 创建日期起 (ERDAT)
    createDateTo, // 创建日期止
    contractDateFrom, // 合同日期起 (ZHTDAT)
    contractDateTo, // 合同日期止
    supplierCode, // 供方代码 (LIFNR)
    demandCode, // 需方代码 (KUNNR)
  } = req.query;

  const conditions = [];
  const params = [];

  if (contractNo) {
    conditions.push("a.ZHTNO LIKE ?");
    params.push(`%${contractNo}%`);
  }
  if (partNo) {
    conditions.push("a.MATNR LIKE ?");
    params.push(`%${partNo}%`);
  }
  if (createDateFrom) {
    conditions.push("a.ERDAT >= ?");
    params.push(createDateFrom);
  }
  if (createDateTo) {
    conditions.push("a.ERDAT <= ?");
    params.push(createDateTo);
  }
  if (contractDateFrom) {
    conditions.push("a.ZHTDAT >= ?");
    params.push(contractDateFrom);
  }
  if (contractDateTo) {
    conditions.push("a.ZHTDAT <= ?");
    params.push(contractDateTo);
  }
  if (supplierCode) {
    conditions.push("c.LIFNR LIKE ?");
    params.push(`%${supplierCode}%`);
  }
  if (demandCode) {
    conditions.push("b.KUNNR LIKE ?");
    params.push(`%${demandCode}%`);
  }

  const whereClause =
    conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";

  const sql = `
        SELECT
            a.ZHTNO,
            a.MATNR,
            a.MAKTX,
            a.ZZJTYP,
            a.ZHTDAT,
            a.SERNR,
            a.MENGE,
            a.ZHTYP,
            c.LIFNR,
            c.ZGFHT,
            c.ZGFSTA,
            b.KUNNR,
            b.ZXFHT,
            b.ZXFZGJ,
            b.ZXFQRJ,
            b.ZYGZJ,
            b.ZZEJ,
            b.ZXFDATS,
            b.ZXFSTA
        FROM zzlt008 a
        LEFT JOIN zzlt009 b ON a.ZHTNO = b.ZHTNO
        LEFT JOIN zzlt010 c ON a.ZHTNO = c.ZHTNO
        ${whereClause}
        ORDER BY a.ZHTNO DESC
    `;

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("合同查询SQL错误:", err.code, err.errno, err.sqlMessage);
      return res.json({
        success: false,
        message: "查询失败: " + err.message,
        data: [],
      });
    }
    res.json({ success: true, data: results });
  });
});

// ============================================================
//  GET /api/contract/approve  - 合同审批列表
//  参数 type=buyer  ：需方审核，从 zzlt009 取数
//  参数 type=supplier：供方审核，从 zzlt010 取数
// ============================================================
app.get("/api/contract/approve", (req, res) => {
  const type = req.query.type || "buyer"; // 默认需方审核

  let sql;
  if (type === "supplier") {
    // 供方审核：只看 zzlt010 供方信息
    sql = `
      SELECT
          a.ZHTNO,
          a.MATNR,
          a.MAKTX,
          a.ZZJTYP,
          a.ZHTDAT,
          a.SERNR,
          a.MENGE,
          a.ZHTYP,
          c.LIFNR,
          c.ZGFHT,
          c.ZGFSTA,
          '' AS KUNNR,
          '' AS ZXFHT,
          0 AS ZXFZGJ,
          0 AS ZXFQRJ,
          0 AS ZYGZJ,
          0 AS ZZEJ,
          '' AS ZXFDATS,
          '' AS ZXFSTA
      FROM zzlt008 a
      LEFT JOIN zzlt010 c ON a.ZHTNO = c.ZHTNO
      WHERE (c.ZGFSTA NOT IN ('审核通过',''))
      ORDER BY a.ZHTNO DESC
    `;
  } else {
    // 需方审核（默认）：只看 zzlt009 需方信息
    sql = `
      SELECT
          a.ZHTNO,
          a.MATNR,
          a.MAKTX,
          a.ZZJTYP,
          a.ZHTDAT,
          a.SERNR,
          a.MENGE,
          a.ZHTYP,
          '' AS LIFNR,
          '' AS ZGFHT,
          '' AS ZGFSTA,
          b.KUNNR,
          b.ZXFHT,
          b.ZXFZGJ,
          b.ZXFQRJ,
          b.ZYGZJ,
          b.ZZEJ,
          b.ZXFDATS,
          b.ZXFSTA
      FROM zzlt008 a
      LEFT JOIN zzlt009 b ON a.ZHTNO = b.ZHTNO
      WHERE (b.ZXFSTA IS NULL OR b.ZXFSTA NOT IN ('可报价', '审核通过'))
      ORDER BY a.ZHTNO DESC
    `;
  }

  db.query(sql, (err, results) => {
    if (err) {
      console.error(
        "合同审批查询SQL错误:",
        err.code,
        err.errno,
        err.sqlMessage,
      );
      return res.json({
        success: false,
        message: "查询失败: " + err.message,
        data: [],
      });
    }
    res.json({ success: true, data: results });
  });
});

// ============================================================
//  POST /api/contract/approve  - 合同审批（通过/驳回）
//  参数 type=buyer  ：需方审核，更新 zzlt009 的 ZXFSTA
//  参数 type=supplier：供方审核，更新 zzlt010 的 ZGFSTA
//  请求体: { type, action, contracts: [合同编号数组] }
// ============================================================
app.post("/api/contract/approve", (req, res) => {
  const { type, action, contracts } = req.body;

  // ===== 参数校验 =====
  if (
    !type ||
    !action ||
    !contracts ||
    !Array.isArray(contracts) ||
    contracts.length === 0
  ) {
    return res.json({
      success: false,
      message: "参数错误：type、action 和 contracts 不能为空",
    });
  }

  if (type !== "buyer" && type !== "supplier") {
    return res.json({
      success: false,
      message: "审批类型错误，仅支持 buyer(需方) 或 supplier(供方)",
    });
  }

  if (action !== "approve" && action !== "reject") {
    return res.json({
      success: false,
      message: "操作类型错误，仅支持 approve(通过) 或 reject(驳回)",
    });
  }

  // ===== 机型和状态码映射 =====
  // ZXFSTA: 1=待主管审核, 2=可报价, 3=待财务审核, 4=审核通过
  // ZGFSTA: 1=待主管审核, 2=待财务审核, 3=审核通过

  let table, field;

  if (type === "buyer") {
    table = "zzlt009";
    field = "ZXFSTA";
  } else {
    table = "zzlt010";
    field = "ZGFSTA";
  }

  // 构建 CASE WHEN 语句
  let caseWhen;
  if (action === "approve") {
    // 通过：状态向前流转
    if (type === "buyer") {
      // 待主管审核(1) → 待财务审核(3), 待财务审核(3) → 审核通过(4)
      caseWhen = `CASE WHEN ${field} = '待主管审核' THEN '3' WHEN ${field} = '待财务审核' THEN '审核通过' ELSE ${field} END`;
    } else {
      // 待主管审核(1) → 待财务审核(2), 待财务审核(2) → 审核通过(3)
      caseWhen = `CASE WHEN ${field} = '待主管审核' THEN '待财务审核' WHEN ${field} = '待财务审核' THEN '审核通过' ELSE ${field} END`;
    }
  } else {
    // 驳回：状态向后回退
    if (type === "buyer") {
      // 待财务审核(3) → 待主管审核(1), 审核通过(4) → 待财务审核(3)
      caseWhen = `CASE WHEN ${field} = '待财务审核' THEN '待主管审核' WHEN ${field} = '审核通过' THEN '待财务审核' ELSE ${field} END`;
    } else {
      // 待财务审核(2) → 待主管审核(1), 审核通过(3) → 待财务审核(2)
      caseWhen = `CASE WHEN ${field} = '待财务审核' THEN '待主管审核' WHEN ${field} = '审核通过' THEN '待财务审核' ELSE ${field} END`;
    }
  }

  const placeholders = contracts.map(() => "?").join(",");
  const sql = `UPDATE ${table} SET ${field} = ${caseWhen} WHERE ZHTNO IN (${placeholders})`;

  db.query(sql, contracts, (err, result) => {
    if (err) {
      console.error("合同审批SQL错误:", err.code, err.errno, err.sqlMessage);
      return res.json({
        success: false,
        message: "审批操作失败: " + err.message,
        affectedRows: 0,
      });
    }

    const actionLabel = action === "approve" ? "通过" : "驳回";
    const typeLabel = type === "buyer" ? "需方" : "供方";
    console.log(
      `✅ 合同${actionLabel}成功，影响 ${result.affectedRows} 条记录（${typeLabel}审核）`,
    );

    res.json({
      success: true,
      message: `${typeLabel}审核${actionLabel}成功`,
      affectedRows: result.affectedRows,
    });
  });
});

// ============================================================
//  代码映射（中文显示值 → 单字符编码，对应 varchar(1) 字段）
// ============================================================
const CODE_MAP = {
  // 系数类型
  factorType: {
    国内租赁系数: "1",
    国际租赁系数: "2",
  },
  // 供方状态
  supplierStatus: {
    待主管审核: "1",
    待财务审核: "2",
    审核通过: "3",
  },
  // 需方状态
  demStatus: {
    待主管审核: "1",
    可报价: "2",
    待财务审核: "3",
    审核通过: "4",
  },
  // 需方系数类型（同供方）
  demFactorType: {
    国内租赁系数: "1",
    国际租赁系数: "2",
  },
};

function mapCode(category, value) {
  const map = CODE_MAP[category];
  return map && map[value] ? map[value] : value || "";
}

// ============================================================
//  启动服务
// ============================================================
app.listen(PORT, () => {
  console.log(`🚀 航材租赁系统后端服务已启动: http://localhost:${PORT}`);
  console.log(`   POST /api/contract/save   - 保存合同`);
  console.log(`   GET  /api/contract/query   - 合同查询（多条件）`);
  console.log(`   GET  /api/contract/nextNo  - 获取合同编号`);
  console.log(`   GET  /api/contract/approve - 合同审批列表`);
});
