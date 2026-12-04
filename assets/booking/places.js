(function (global) {
  'use strict';

  var directory = { landmarks: [], borderCrossings: {} };
  var pending;
  var han = /\p{Script=Han}/u;
  var districts = {
    '天河区': 'Tianhe District', '海珠区': 'Haizhu District', '越秀区': 'Yuexiu District',
    '番禺区': 'Panyu District', '白云区': 'Baiyun District', '荔湾区': 'Liwan District',
    '福田区': 'Futian District', '南山区': 'Nanshan District', '罗湖区': 'Luohu District',
    '宝安区': "Bao’an District", '龙岗区': 'Longgang District', '盐田区': 'Yantian District',
    '浦东新区': 'Pudong New Area', '黄浦区': 'Huangpu District', '静安区': "Jing’an District",
    '闵行区': 'Minhang District', '长宁区': 'Changning District', '徐汇区': 'Xuhui District',
    '香洲区': 'Xiangzhou District', '拱北': 'Gongbei', '横琴': 'Hengqin',
    '朝阳区': 'Chaoyang District', '东城区': 'Dongcheng District', '西城区': 'Xicheng District',
    '顺义区': 'Shunyi District', '大兴区': 'Daxing District'
  };

  function normalize(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  function cityKey(value) {
    return normalize(String(value || '').replace(/(?:特别行政区|自治州|地区|盟|市)$/, ''));
  }

  function load() {
    if (!pending) {
      pending = fetch('/data/booking-places.json?v=20261204')
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (!data) return;
          if (Array.isArray(data.landmarks)) directory.landmarks = data.landmarks;
          if (data.borderCrossings && typeof data.borderCrossings === 'object') directory.borderCrossings = data.borderCrossings;
        })
        .catch(function () {});
    }
    return pending;
  }

  function landmarks(query, city) {
    var key = normalize(query);
    if (key.length < 2) return [];
    var region = cityKey(city);
    return directory.landmarks.filter(function (place) {
      if (cityKey(place.city) !== region || !coordinates(place) || !place.nameEn || !place.address) return false;
      return [place.nameEn].concat(place.aliases || []).some(function (alias) {
        return normalize(alias).includes(key);
      });
    });
  }

  function coordinates(place) {
    return Number.isFinite(place.lat) && Number.isFinite(place.lng) &&
      Math.abs(place.lat) <= 90 && Math.abs(place.lng) <= 180;
  }

  function distance(a, b) {
    if (!coordinates(a) || !coordinates(b)) return Infinity;
    var rad = Math.PI / 180;
    var dLat = (a.lat - b.lat) * rad;
    var dLng = (a.lng - b.lng) * rad;
    var sinLat = Math.sin(dLat / 2), sinLng = Math.sin(dLng / 2);
    var haversine = sinLat * sinLat + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * sinLng * sinLng;
    return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, haversine)));
  }

  function sameCity(a, b) {
    return !a.city || !b.city || cityKey(a.city) === cityKey(b.city);
  }

  function sameName(a, b) {
    var names = [normalize(a.name), normalize(a.nameEn)].filter(Boolean);
    return [normalize(b.name), normalize(b.nameEn)].some(function (name) { return names.includes(name); });
  }

  // Nearby ancillary POIs can be the garage, lobby or an individual shop in a larger venue.
  function ancillary(place) {
    return /停车场|停車場|出入口|入口|出口|充电站|充電站|车库|車庫|\b(?:entrance|exit|car park|parking|garage|charging station)\b/i
      .test([place.name, place.nameEn].join(' '));
  }

  function merge(first, next, allowNearby) {
    var matches = next.map(function () { return -1; });
    var used = new Set();
    function nearest(candidate, matchesPlace) {
      var bestIndex = -1;
      var bestDistance = Infinity;
      first.forEach(function (place, index) {
        if (used.has(index) || !sameCity(place, candidate) || !matchesPlace(place, candidate)) return;
        var meters = distance(place, candidate);
        if (bestIndex < 0 || meters < bestDistance) {
          bestIndex = index;
          bestDistance = meters;
        }
      });
      return bestIndex;
    }
    function assign(index, candidate, matchesPlace) {
      var firstIndex = nearest(candidate, matchesPlace);
      if (firstIndex < 0) return;
      matches[index] = firstIndex;
      used.add(firstIndex);
    }

    next.forEach(function (candidate, index) { assign(index, candidate, sameName); });
    if (allowNearby) {
      next.forEach(function (candidate, index) {
        if (matches[index] !== -1) return;
        assign(index, candidate, function (place) {
          return han.test(place.name || '') && !place.nameEn &&
            ancillary(place) === ancillary(candidate) && distance(place, candidate) <= 150;
        });
      });
    }

    var result = first.slice();
    next.forEach(function (candidate, index) {
      var firstIndex = matches[index];
      if (firstIndex < 0) {
        result.push(candidate);
        return;
      }
      var current = result[firstIndex];
      result[firstIndex] = Object.assign({}, current, {
        nameEn: current.nameEn || candidate.nameEn,
        districtEn: current.districtEn || candidate.districtEn
      });
    });
    return result;
  }

  function districtLabel(place) {
    return place.districtEn || districts[place.district] || '';
  }

  function display(point, cityEn, zh) {
    var address = String(point && point.address || '');
    if (zh) return { label: address, driverAddress: '' };
    var nameEn = point && point.nameEn;
    return {
      label: nameEn || (han.test(address) ? cityEn : address),
      driverAddress: han.test(address) ? address : ''
    };
  }

  function borderInfo(id, zh) {
    if (!id || !Object.prototype.hasOwnProperty.call(directory.borderCrossings, id)) return null;
    var crossing = directory.borderCrossings[id];
    var content = crossing && crossing[zh ? 'zh' : 'en'];
    return content && ['port', 'documents', 'duration', 'inspection'].every(function (field) {
      return typeof content[field] === 'string' && content[field].trim();
    }) ? content : null;
  }

  global.LyctBookingPlaces = {
    load: load,
    landmarks: landmarks,
    merge: merge,
    display: display,
    districtLabel: districtLabel,
    cityKey: cityKey,
    borderInfo: borderInfo,
    containsChinese: function (value) { return han.test(value || ''); }
  };
})(window);
